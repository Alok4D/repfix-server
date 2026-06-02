import config from "../../config";
import { prisma } from "../../prisma/prisma";
import emailSender from "../../utils/emailSender";
import { IContact } from "./contact.interface";

const createContact = async (payload: IContact) => {
  // route mapping for topics
  const topicMapping: Record<string, string> = {
    "Sales / pricing question": "hello@repfix.ai",
    "Technical support": "hello@repfix.ai",
    "Press / media inquiry": "press@repfix.ai",
    "Partnership / affiliate": "hello@repfix.ai",
    "Compliance / data request": "privacy@repfix.ai",
    Other: "hello@repfix.ai",
  };

  const recipient =
    topicMapping[payload.topic] ||
    (config.admin.email as string) ||
    "hello@repfix.ai";

  const result = await prisma.contact.create({
    data: payload,
  });

  // Send email to routed inbox
  await emailSender({
    subject: `New Contact Message (${payload.topic}) from ${payload.name}`,
    email: recipient,
    html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: auto; padding: 30px; border: 1px solid #e0e0e0; border-radius: 12px; background-color: #fdfdfd; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
        <div style="text-align: center; margin-bottom: 25px;">
           <h2 style="color: #1a1a1a; margin: 0; font-size: 24px; border-bottom: 2px solid #007bff; display: inline-block; padding-bottom: 5px;">New Inquiry Received</h2>
        </div>
        <p style="font-size: 16px; color: #444; line-height: 1.5;">Hello,</p>
        <p style="font-size: 16px; color: #444; line-height: 1.5;">You have received a new message through the website contact form. Here are the details:</p>

        <div style="background-color: #ffffff; padding: 20px; border-radius: 8px; border: 1px solid #eaeaea; margin-top: 25px;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 8px 0; color: #666; width: 120px;"><strong>Name:</strong></td>
              <td style="padding: 8px 0; color: #333;">${payload.name}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #666;"><strong>Email:</strong></td>
              <td style="padding: 8px 0; color: #333;"><a href="mailto:${payload.email}" style="color: #007bff; text-decoration: none;">${payload.email}</a></td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #666;"><strong>Topic:</strong></td>
              <td style="padding: 8px 0; color: #333;">${payload.topic}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #666; vertical-align: top;"><strong>Message:</strong></td>
              <td style="padding: 8px 0; color: #333; line-height: 1.6;">
                <div style="background-color: #f9f9f9; padding: 12px; border-radius: 4px; border-left: 4px solid #007bff; font-style: italic;">
                  "${payload.message}"
                </div>
              </td>
            </tr>
          </table>
        </div>

        <div style="margin-top: 30px; text-align: center; padding-top: 20px; border-top: 1px solid #eee;">
          <p style="font-size: 13px; color: #999; margin: 0;">Automated notification from RepFix AI System</p>
        </div>
      </div>
    `,
  });

  // Send thank you email to User
  await emailSender({
    subject: "We Received Your Message - RepFix AI",
    email: payload.email,
    html: `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: auto; padding: 40px 30px; border: 1px solid #e0e0e0; border-radius: 15px; background-color: #ffffff; box-shadow: 0 10px 30px rgba(0,0,0,0.08);">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #007bff; margin: 0; font-size: 28px; letter-spacing: -0.5px;">RepFix AI</h1>
          <p style="color: #777; font-size: 14px; margin-top: 5px; text-transform: uppercase; letter-spacing: 1px;">Reputation Management Excellence</p>
        </div>

        <div style="text-align: center; margin-bottom: 30px;">
          <h2 style="color: #1a1a1a; font-size: 22px; margin-bottom: 10px;">Have Questions? Talk to a Reputation Specialist</h2>
          <p style="font-size: 16px; color: #555; line-height: 1.6; margin: 0;">Hello <strong>${payload.name}</strong>,</p>
        </div>

        <p style="font-size: 16px; color: #555; line-height: 1.7; text-align: center;">
          Our team responds to every inquiry personally. Most requests are answered within 4 hours during business hours (Mon-Fri, 9am-9pm EST).
        </p>

        <div style="background-color: #f0f7ff; padding: 25px; border-radius: 10px; margin: 30px 0; border-left: 5px solid #007bff;">
          <p style="margin: 0 0 10px 0; color: #007bff; font-weight: bold; font-size: 14px; text-transform: uppercase;">Message Summary</p>
          <p style="margin: 0; font-style: italic; color: #444; line-height: 1.6;">"${payload.message}"</p>
        </div>

        <div style="text-align: center; margin-top: 20px;">
          <a href="${(config as any).calendly?.url || process.env.CALENDLY_URL || "#"}" style="background-color: transparent; color: #007bff; padding: 12px 18px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px;">Book a 15-min Call ↗</a>
        </div>

        <div style="margin-top: 40px; padding-top: 25px; border-top: 1px solid #eee; text-align: center;">
          <p style="font-size: 13px; color: #aaa; margin: 0;">&copy; 2026 RepFix AI. All rights reserved.</p>
          <p style="font-size: 12px; color: #bbb; margin-top: 5px;">If you didn't send this message, please ignore this email.</p>
        </div>
      </div>
    `,
  });

  return result;
};

export const ContactService = {
  createContact,
};
