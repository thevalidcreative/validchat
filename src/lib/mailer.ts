import nodemailer, { type Transporter } from "nodemailer";
import { emailConfigured } from "./env";

let transport: Transporter | undefined;

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Plain paragraphs plus one optional button. All text is escaped. */
export async function sendMail(mail: { to: string; subject: string; lines: string[]; action?: { label: string; url: string }; replyTo?: string }) {
  if (!emailConfigured()) throw new Error("Email is not configured");
  transport ??= nodemailer.createTransport(process.env.SMTP_URL);
  const { action, lines } = mail;
  await transport.sendMail({
    from: process.env.MAIL_FROM,
    to: mail.to,
    replyTo: mail.replyTo,
    subject: mail.subject.replace(/[\r\n]+/g, " ").slice(0, 150),
    text: [...lines, ...(action ? [`${action.label}: ${action.url}`] : [])].join("\n\n"),
    html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#14231f;max-width:560px">${lines
      .map((l) => `<p style="white-space:pre-wrap;margin:0 0 16px">${escape(l)}</p>`)
      .join("")}${
      action
        ? `<p><a href="${escape(action.url)}" style="display:inline-block;background:#0f5c4a;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escape(action.label)}</a></p>`
        : ""
    }</div>`,
  });
}
