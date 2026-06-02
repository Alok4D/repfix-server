import json
import os
from typing import Any, Dict, List
from urllib.parse import urlparse

from app.api.schemas.reputation import ReputationAnalysisRequest, ReputationAnalysisResult
from app.core.config import settings
from app.core.logger import logger
from langchain_openai import ChatOpenAI

try:
    from perplexity import Perplexity
except ImportError:
    Perplexity = None


class ReputationAnalysisError(Exception):
    """Raised when the reputation analysis workflow cannot complete."""


class PerplexityReputationAnalyzer:
    def __init__(self) -> None:
        self.api_key = settings.api_key
        
        # Setup OpenAI for rigidly structuring the final JSON report
        self.llm = ChatOpenAI(
            api_key=settings.OPENAI_API_KEY.get_secret_value() if hasattr(settings.OPENAI_API_KEY, "get_secret_value") else settings.OPENAI_API_KEY,
            model="gpt-4.1",
            temperature=0,
        )

    def analyze(self, request: ReputationAnalysisRequest) -> ReputationAnalysisResult:
        if not self.api_key:
            raise ReputationAnalysisError("PERPLEXITY_API_KEY is not configured.")

        # Ensure the perplexity client works if it uses env variables internally
        os.environ["PERPLEXITY_API_KEY"] = self.api_key
        
        # Step 1: Perform precise Web Search targeting negative and positive impressions using Perplexity Search API
        search_snippets = self._execute_search_queries(request)

        # Step 2: Push raw snippets into our strict LLM to categorize and format JSON
        structured_payload = self._synthesize_with_llm(request, search_snippets)
        return ReputationAnalysisResult.model_validate(structured_payload)

    def _execute_search_queries(self, request: ReputationAnalysisRequest) -> str:
        if Perplexity is None:
            raise ReputationAnalysisError("The 'perplexityai' library is not installed.")
            
        client = Perplexity()
        
        # Build strict queries explicitly targeting the exact identifiers given
        queries = []
        
        # 1. Target the exact URLs
        if request.known_websites:
            for site in request.known_websites:
                queries.append(f'"{site}"')
                queries.append(f'"{site}" controversy OR negative OR criticism')
                
        # 2. Target the exact usernames
        if request.known_usernames:
            for username in request.known_usernames:
                queries.append(f'"{username}"')
                queries.append(f'"{username}" review OR reputation OR backlash')
                
        # 3. If no targeted inputs exist, fallback to their full name tightly wrapped
        if not queries:
            queries.append(f'"{request.full_name}" feedback OR reputation')
            queries.append(f'"{request.full_name}" negative reviews OR criticism')

        # Explicitly target given websites to scrape their domains
        domain_filters = []
        if request.known_websites:
            for site in request.known_websites:
                try:
                    domain = urlparse(site).netloc.lower()
                    if not domain:
                        domain = site.split("/")[0].lower()
                    if domain.startswith("www."):
                        domain = domain[4:]
                    if domain:
                        domain_filters.append(domain)
                except Exception:
                    pass
        
        # Social domains we care about deeply for negative user comments
        social_domains = ["facebook.com", "instagram.com", "linkedin.com", "youtube.com", "twitter.com", "x.com", "github.com", "reddit.com", "tiktok.com"]
        all_domains = list(set(domain_filters + social_domains))

        aggregated = []
        try:
            # 1. Targeted negative search broadly across the whole web
            search = client.search.create(
                query=queries,
                max_results=10,
                max_tokens_per_page=4096
            )
            for res in getattr(search, "results", []):
                aggregated.append(f"Source: {res.url}\nTitle: {res.title}\nContent: {getattr(res, 'snippet', '')[:4000]}")
        except Exception as exc:
            logger.warning("Perplexity Broad Search API failed: %s", exc)
            
        try:
            # 2. Strict domain filtering focusing only on comments & social platforms
            domain_search = client.search.create(
                query=queries,
                search_domain_filter=all_domains,
                max_results=15,
                max_tokens_per_page=4096
            )
            for res in getattr(domain_search, "results", []):
                # Loose deduplication by URL check
                if f"Source: {res.url}" not in "".join(aggregated):
                    aggregated.append(f"Source: {res.url}\nTitle: {res.title}\nContent: {getattr(res, 'snippet', '')[:4000]}")
        except Exception as exc:
            logger.warning("Perplexity Domain Search API failed: %s", exc)

        if not aggregated:
            raise ReputationAnalysisError("Could not retrieve any valid search results from Perplexity Search API.")

        return "\n\n---\n\n".join(aggregated)

    def _synthesize_with_llm(self, request: ReputationAnalysisRequest, snippets: str) -> Dict[str, Any]:
        prompt = self._build_prompt(request, snippets)
        try:
            response = self.llm.invoke(prompt)
            content = getattr(response, "content", "")
            return self._parse_json_payload(content)
        except Exception as exc:
            logger.error("LLM Synthesize failed: %s", exc, exc_info=True)
            raise ReputationAnalysisError(f"LLM Synthesize failed: {exc}") from exc

    def _build_prompt(self, request: ReputationAnalysisRequest, snippets: str) -> str:
        known_usernames = ", ".join(request.known_usernames) if request.known_usernames else "None provided"
        known_websites = ", ".join(request.known_websites) if request.known_websites else "None provided"

        return (
            "You are a strict reputation research analyst. "
            "You must synthesize the raw web snippets below to evaluate the target person's public reputation. "
            "Your MAIN GOAL is to find NEGATIVE impressions from the given links and social media post comments (Facebook, Instagram, LinkedIn, YouTube, Github). "
            "Also find positive impressions, but strictly prioritize finding ALL negative reputation signals, toxicity, failures, and their exact sources. "
            "CRITICAL RULE 1: STRICT IDENTITY MATCHING. You MUST only evaluate data logically associated with the exact URLs and Usernames provided. Do NOT hallucinate or attribute data from other people with similar names.\n"
            "CRITICAL RULE 2: PRIVACY & ACCESS. If a provided profile (especially LinkedIn or Facebook) is private and you only see generic login/signup content in the snippets, you MUST explicitly state in `model_notes` and `verdict` that the profile data is private/inaccessible and explain why.\n"
            "Do not invent facts. Link all claims back to the provided source URLs. If evidence is weak or none exists, say so clearly.\n"
            "Return valid JSON only. No markdown fences, no extra text.\n\n"
            "Target person details:\n"
            f"- Full name: {request.full_name}\n"
            f"- Location: {request.location or 'Unknown'}\n"
            f"- Occupation: {request.occupation or 'Unknown'}\n"
            f"- Known usernames: {known_usernames}\n"
            f"- Known websites: {known_websites}\n"
            f"- Conversation summary: {request.conversation_summary or 'None provided'}\n"
            f"- Extra context: {request.extra_context or 'None provided'}\n\n"
            "--- RAW INTERNET SEARCH SNIPPETS FROM PERPLEXITY ---\n"
            f"{snippets}\n"
            "-----------------------------------\n\n"
            "Produce JSON with this exact shape:\n"
            "{\n"
            '  "subject": "string",\n'
            '  "confidence": 0.0,\n'
            '  "reputation_score": 0,\n'
            '  "verdict": "string",\n'
            '  "discovered_accounts": [\n'
            "    {\n"
            '      "platform": "string",\n'
            '      "handle": "string or null",\n'
            '      "profile_url": "string or null",\n'
            '      "confidence": 0.0,\n'
            '      "evidence": ["string contains citation URLs"]\n'
            "    }\n"
            "  ],\n"
            '  "strengths": ["string contains citation URLs"],\n'
            '  "risks": ["string focused deeply on negative comments/posts, MUST include citation URLs for each claim"],\n'
            '  "themes": [\n'
            "    {\n"
            '      "label": "string",\n'
            '      "sentiment": "positive|mixed|negative|neutral",\n'
            '      "summary": "string",\n'
            '      "supporting_evidence": ["string contains citation URLs"]\n'
            "    }\n"
            "  ],\n"
            '  "sources": [\n'
            "    {\n"
            '      "title": "string",\n'
            '      "url": "string",\n'
            '      "relevance": "string"\n'
            "    }\n"
            "  ],\n"
            '  "model_notes": "Mention uncertainty, whether negative comments were found, and that the report is based on public web data."\n'
            "}\n\n"
            "Scoring guidance:\n"
            "- reputation_score 80-100 means mostly positive public footprint.\n"
            "- reputation_score 50-79 means mixed or limited evidence.\n"
            "- reputation_score 0-49 means notable negative signals or repeated concerns.\n"
            "- confidence should reflect identity certainty and source coverage, not rhetorical certainty.\n"
        )

    def _parse_json_payload(self, raw_text: str) -> Dict[str, Any]:
        cleaned_text = raw_text.strip()
        if cleaned_text.startswith("```"):
            cleaned_text = cleaned_text.strip("`")
            if cleaned_text.lower().startswith("json"):
                cleaned_text = cleaned_text[4:].strip()

        try:
            return json.loads(cleaned_text)
        except json.JSONDecodeError:
            start_index = cleaned_text.find("{")
            end_index = cleaned_text.rfind("}")
            if start_index == -1 or end_index == -1 or end_index <= start_index:
                raise ReputationAnalysisError("Synthesizer did not return valid JSON.")

            try:
                return json.loads(cleaned_text[start_index : end_index + 1])
            except json.JSONDecodeError as exc:
                raise ReputationAnalysisError("Synthesizer returned malformed JSON.") from exc

