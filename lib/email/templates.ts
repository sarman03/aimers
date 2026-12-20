import { absoluteUrl } from "@/lib/seo";
import { renderEmail, type Template } from "./layout";

/** For accounts an admin created: the student has never chosen a password. */
const firstPassword = (needed?: boolean) => (needed ? [`First time logging in? Set your password here: ${absoluteUrl("/forgot-password")}`] : undefined);
const dear = (name: string) => `Dear ${name},`;

export function otpEmail(otp: string): Template {
  return renderEmail({
    subject: "Your Aimers verification code",
    preview: "Use this code on the Aimers website. It is valid for 10 minutes.",
    heading: "Your verification code",
    paragraphs: ["Enter this code on the Aimers website:"],
    code: otp,
    after: ["It is valid for 10 minutes. Do not share it with anyone."],
  });
}

export function guardianConsentEmail(args: { guardianName: string; studentName: string; link: string }): Template {
  return renderEmail({
    subject: `Please confirm ${args.studentName}'s Aimers account`,
    preview: `${args.studentName} is under 18, so we need your consent.`,
    heading: "We need your consent",
    greeting: dear(args.guardianName),
    paragraphs: [
      [{ b: args.studentName }, " has registered on Aimers and gave your email as their parent or guardian. Because they are under 18, we need your consent before they can buy a course."],
    ],
    button: { href: args.link, label: "Review and confirm" },
    after: ["The link is valid for 7 days."],
  });
}

export function paymentConfirmationEmail(args: {
  studentName: string;
  courseTitle: string;
  batchName: string;
  amount: string;
  receiptNo: string;
  validUntil: string;
  link: string;
  needsPassword?: boolean;
}): Template {
  return renderEmail({
    subject: `You're enrolled: ${args.courseTitle}`,
    preview: `Your payment of ${args.amount} was received and your course is active.`,
    heading: "You're enrolled",
    greeting: dear(args.studentName),
    paragraphs: [["Your payment of ", { b: args.amount }, " was received and your course is active."]],
    details: [["Course", args.courseTitle], ["Batch", args.batchName], ["Receipt", args.receiptNo], ["Valid until", args.validUntil]],
    button: { href: args.link, label: "Open my course" },
    after: firstPassword(args.needsPassword),
  });
}

export function accessGrantedEmail(args: { studentName: string; courses: { title: string; batchName: string; validUntil: string }[]; link: string; needsPassword?: boolean }): Template {
  const one = args.courses.length === 1;
  return renderEmail({
    subject: one ? `Your course is active: ${args.courses[0].title}` : "Your Aimers courses are active",
    preview: one ? "The Aimers team has given you access." : `The Aimers team has given you access to ${args.courses.length} courses.`,
    heading: one ? "Your course is active" : "Your courses are active",
    greeting: dear(args.studentName),
    paragraphs: [`The Aimers team has given you access to ${one ? "this course" : "these courses"}. There is nothing to pay.`],
    details: args.courses.map((c) => [c.title, `${c.batchName}\nUntil ${c.validUntil}`]),
    button: { href: args.link, label: one ? "Open my course" : "Open my dashboard" },
    after: firstPassword(args.needsPassword),
  });
}

export function classChangedEmail(args: {
  studentName: string;
  classTitle: string;
  kind: "rescheduled" | "cancelled";
  oldTime: string;
  newTime?: string;
  reason?: string;
  link: string;
}): Template {
  const cancelled = args.kind === "cancelled";
  return renderEmail({
    subject: `Class ${args.kind}: ${args.classTitle}`,
    preview: cancelled ? `The class on ${args.oldTime} will not take place.` : `New time: ${args.newTime}`,
    heading: cancelled ? "Class cancelled" : "Class rescheduled",
    greeting: dear(args.studentName),
    paragraphs: [
      cancelled
        ? ["Your live class ", { b: args.classTitle }, ` (was ${args.oldTime}) has been cancelled.`]
        : ["Your live class ", { b: args.classTitle }, ` (was ${args.oldTime}) has moved to `, { b: args.newTime ?? "" }, "."],
    ],
    details: [["Reason", args.reason]],
    button: { href: args.link, label: "See my timetable" },
  });
}

export function welcomeEmail(args: { studentName: string; link: string }): Template {
  return renderEmail({
    subject: "Welcome to Aimers",
    preview: "Your account is ready.",
    heading: "Welcome to Aimers",
    greeting: dear(args.studentName),
    paragraphs: [
      "Welcome to Aimers by Armaan Sood. Your account is ready.",
      "From your dashboard you can browse courses, join live classes, download study material and take tests once you are enrolled.",
    ],
    button: { href: args.link, label: "Open my dashboard" },
  });
}

export function testPublishedEmail(args: { studentName: string; testTitle: string; opens?: string; closes?: string; durationMin: number; link: string }): Template {
  return renderEmail({
    subject: `New test: ${args.testTitle}`,
    preview: args.opens ? `Opens ${args.opens}` : "You can take it now.",
    heading: "A new test is ready",
    greeting: dear(args.studentName),
    paragraphs: [["A new test is ready for you: ", { b: args.testTitle }, ` (${args.durationMin} minutes).`], ...(args.opens || args.closes ? [] : ["You can take it now."])],
    details: [["Opens", args.opens], ["Closes", args.closes]],
    button: { href: args.link, label: "See the test" },
  });
}

export function expiryReminderEmail(args: { studentName: string; courseTitle: string; batchName: string; validUntil: string; daysLeft: number; link: string }): Template {
  const left = args.daysLeft <= 1 ? "tomorrow" : `in ${args.daysLeft} days`;
  return renderEmail({
    subject: `Your course access ends ${left}: ${args.courseTitle}`,
    preview: `Access ends on ${args.validUntil}.`,
    heading: `Your access ends ${left}`,
    greeting: dear(args.studentName),
    paragraphs: [
      ["Your access to ", { b: args.courseTitle }, ` (${args.batchName}) ends ${left}, on `, { b: args.validUntil }, "."],
      "After that date live classes, study material and tests for this course are no longer available. Renew from your course page to keep going.",
    ],
    button: { href: args.link, label: "Open my course" },
  });
}

export function classReminderEmail(args: { studentName: string; classTitle: string; subjectName: string; time: string; durationMin: number; link: string }): Template {
  const what = args.subjectName ? `${args.classTitle} (${args.subjectName})` : args.classTitle;
  return renderEmail({
    subject: `Live class at ${args.time}: ${args.classTitle}`,
    preview: `Starts at ${args.time}. The Join button opens 15 minutes before.`,
    heading: "Your class starts soon",
    greeting: dear(args.studentName),
    paragraphs: [
      ["Your live class ", { b: what }, " starts at ", { b: args.time }, ` and runs for ${args.durationMin} minutes.`],
      "The Join button opens 15 minutes before the start.",
    ],
    button: { href: args.link, label: "Go to my classes" },
  });
}

/** Sent straight away, never queued, so the temporary password is not stored anywhere. */
export function teacherWelcomeEmail(args: { teacherName: string; email: string; password: string; link: string; again?: boolean }): Template {
  return renderEmail({
    subject: args.again ? "Your new Aimers password" : "Your Aimers teacher account",
    preview: "Log in with your email and this temporary password.",
    heading: args.again ? "Your new temporary password" : "Your teacher account is ready",
    greeting: dear(args.teacherName),
    paragraphs: [
      args.again
        ? "The Aimers team has given you a new temporary password. Your old password no longer works."
        : "The Aimers team has created a teacher account for you. You can see your classes and batches, upload study material, write questions and build tests.",
      "Log in with these details. After logging in, you'll be asked to choose your own password.",
    ],
    details: [["Email", args.email], ["Temporary password", args.password]],
    button: { href: args.link, label: "Log in" },
    after: ["Don't share this password with anyone."],
  });
}

/** To the team: a student pressed "Enrol on WhatsApp". */
export function enrolmentRequestAlert(args: { studentName: string; mobile: string; email: string; city: string; courseTitle: string; needsConsent: boolean; link: string }): Template {
  return renderEmail({
    subject: `New enrolment request: ${args.studentName}, ${args.courseTitle}`,
    preview: `${args.studentName} wants to enrol.`,
    heading: "New enrolment request",
    audience: "team",
    paragraphs: [
      [{ b: args.studentName }, " pressed \"Enrol on WhatsApp\". If their message hasn't arrived, you can contact them with these details."],
      ...(args.needsConsent ? [[{ b: "Under 18: " }, "a parent or guardian has not given consent yet."]] : []),
    ],
    details: [["Course", args.courseTitle], ["Mobile", args.mobile], ["Email", args.email], ["City", args.city]],
    button: { href: args.link, label: "Open enrolment requests" },
  });
}

/** To the team: someone sent the contact form. */
export function enquiryAlert(args: { name: string; mobile: string; email: string; purpose: string; message: string; link: string }): Template {
  return renderEmail({
    subject: `New enquiry: ${args.name}, ${args.purpose}`,
    preview: args.message.slice(0, 120) || `${args.name} asked to be contacted.`,
    heading: "New website enquiry",
    audience: "team",
    paragraphs: [[{ b: args.name }, " sent a message from the website."]],
    details: [["About", args.purpose], ["Mobile", args.mobile], ["Email", args.email], ["Message", args.message]],
    button: { href: args.link, label: "Open enquiries" },
  });
}

type ClassSummary = { teacherName: string; classTitle: string; subject: string; batches: string; time: string; durationMin: number };

/** To the team: a teacher asked for a class, or changed one of their approved classes. */
export function classRequestAlert(args: ClassSummary & { kind: "requested" | "rescheduled" | "cancelled"; reason?: string; link: string }): Template {
  const what = { requested: "asked to schedule", rescheduled: "rescheduled", cancelled: "cancelled" }[args.kind];
  return renderEmail({
    subject: args.kind === "requested" ? `Class request from ${args.teacherName}: ${args.classTitle}` : `${args.teacherName} ${what} ${args.classTitle}`,
    preview: args.kind === "requested" ? "Approve it so students can see it." : `Students have been told.`,
    heading: args.kind === "requested" ? "New class request" : args.kind === "rescheduled" ? "A class was rescheduled" : "A class was cancelled",
    audience: "team",
    paragraphs: [
      [{ b: args.teacherName }, ` ${what} a live class.`],
      args.kind === "requested"
        ? "Students can't see it until you approve it. If you decline it, the teacher is told."
        : "Students in its batches have a dashboard notice and an email.",
    ],
    details: [["Class", args.classTitle], ["Subject", args.subject], ["Batches", args.batches], [args.kind === "cancelled" ? "Was at" : "When", `${args.time}, ${args.durationMin} min`], ["Reason", args.reason]],
    button: { href: args.link, label: args.kind === "requested" ? "Review the request" : "Open the class" },
  });
}

/** To the teacher: the admin approved or declined their class. */
export function classDecisionEmail(args: ClassSummary & { approved: boolean; reason?: string; link: string }): Template {
  return renderEmail({
    subject: args.approved ? `Approved: ${args.classTitle}` : `Not approved: ${args.classTitle}`,
    preview: args.approved ? "Your class is on the students' timetable." : "The admin didn't approve your class.",
    heading: args.approved ? "Your class is approved" : "Your class wasn't approved",
    greeting: dear(args.teacherName),
    paragraphs: [
      args.approved
        ? "Students in its batches can now see it, and they get a reminder before it starts."
        : "The admin didn't approve this class, so students won't see it. You can ask for another time.",
    ],
    details: [["Class", args.classTitle], ["Subject", args.subject], ["Batches", args.batches], ["When", `${args.time}, ${args.durationMin} min`], ["Reason", args.reason]],
    button: { href: args.link, label: "See my classes" },
  });
}

type ProfileChangeLine = { label: string; before: string | null; after: string | null };
const shown = (field: string, v: string | null) => (field === "Photo" ? (v ? "New photo" : "No photo") : v ? (v.length > 120 ? `${v.slice(0, 117)}…` : v) : "(empty)");

/** To the team: a teacher asked to change their profile. */
export function profileRequestAlert(args: { teacherName: string; changes: ProfileChangeLine[]; link: string }): Template {
  return renderEmail({
    subject: `Profile changes from ${args.teacherName}`,
    preview: "Approve them to update their profile.",
    heading: "A teacher updated their profile",
    audience: "team",
    paragraphs: [[{ b: args.teacherName }, " asked to change their profile. Nothing changes until you approve it."]],
    details: args.changes.map((c): [string, string] => [c.label, shown(c.label, c.after)]),
    button: { href: args.link, label: "Review the changes" },
  });
}

/** To the teacher: their profile changes were approved or declined. */
export function profileDecisionEmail(args: { teacherName: string; approved: boolean; reason?: string; link: string }): Template {
  return renderEmail({
    subject: args.approved ? "Your profile changes are approved" : "Your profile changes weren't approved",
    preview: args.approved ? "Your profile now shows them." : "The admin didn't approve your changes.",
    heading: args.approved ? "Profile updated" : "Changes not approved",
    greeting: dear(args.teacherName),
    paragraphs: [args.approved ? "The admin approved your changes, and your profile now shows them." : "The admin didn't approve your profile changes, so your profile stays as it was."],
    details: [["Reason", args.reason || undefined]],
    button: { href: args.link, label: "Open my settings" },
  });
}
