import json

from app.api.schemas.reputation import ReputationAnalysisRequest
from app.services.reputation_analyzer import PerplexityReputationAnalyzer


def main() -> None:
    analyzer = PerplexityReputationAnalyzer()
    request = ReputationAnalysisRequest(
        full_name="Shakib Al Hasan",
        location="Bangladesh",
        occupation="Cricketer and politician",
        known_usernames=["@Sah75official"],
        conversation_summary="Public figure with strong sports reputation and occasional political controversy.",
    )

    result = analyzer.analyze(request)
    print(json.dumps(result.model_dump(), indent=2))


if __name__ == "__main__":
    main()
