"use client";

import { saveSiteSectionAction } from "@/app/admin/website/actions";
import { SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { formatBlocks } from "@/lib/admin/form-data";
import type { SiteContentKey, SiteContentMap } from "@/lib/content/site-content";
import { WHY_ICONS } from "@/lib/content/why-icons";
import { ENQUIRY_PURPOSE_LABELS, ENQUIRY_PURPOSES } from "@/lib/enquiries/purposes";

const ICON_LABELS: Record<(typeof WHY_ICONS)[number], string> = {
  faculty: "Teacher", live: "Live class", tests: "Tests", practice: "Practice", analysis: "Analysis chart", affordable: "Price tag", support: "Support", material: "Books",
};
const LINK_HINT = 'A page path such as "/courses", or a full https:// link.';

type Props = { [K in SiteContentKey]: { sectionKey: K; data: SiteContentMap[K] } }[SiteContentKey];

export function SectionForm(props: Props) {
  const { state, pending, fe, formProps } = useAdminAction(saveSiteSectionAction);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      <input type="hidden" name="key" value={props.sectionKey} />
      {props.sectionKey === "hero" && (
        <>
          <TextField name="eyebrow" label="Small line above the headline" defaultValue={props.data.eyebrow} error={fe.eyebrow} />
          <TextField name="headline" label="Headline" defaultValue={props.data.headline} required error={fe.headline} />
          <TextArea name="description" label="Description" defaultValue={props.data.description} rows={3} required error={fe.description} />
          <TextField name="dates" label="Dates line (optional)" defaultValue={props.data.dates} error={fe.dates} hint="Shown in gold above the buttons. Put · between two dates." />
          <TextField name="audience" label="Who it is for (optional)" defaultValue={props.data.audience} error={fe.audience} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="primaryLabel" label="Main button text" defaultValue={props.data.primaryCta.label} required error={fe.primaryLabel} />
            <TextField name="primaryHref" label="Main button link" defaultValue={props.data.primaryCta.href} required error={fe.primaryHref} hint={LINK_HINT} />
            <TextField name="secondaryLabel" label="Second button text" defaultValue={props.data.secondaryCta.label} required error={fe.secondaryLabel} />
            <TextField name="secondaryHref" label="Second button link" defaultValue={props.data.secondaryCta.href} required error={fe.secondaryHref} hint={`${LINK_HINT} A wa.me link opens WhatsApp; change it here too if your number changes.`} />
          </div>
          <TextArea name="highlights" label="Highlights" defaultValue={props.data.highlights.join("\n")} rows={4} error={fe.highlights} hint="One per line, up to 6. Shown in the moving strip under the banner." />
        </>
      )}
      {props.sectionKey === "about" && (
        <>
          <TextField name="title" label="Title" defaultValue={props.data.title} required error={fe.title} />
          <TextArea name="intro" label="Introduction" defaultValue={props.data.intro} rows={4} required error={fe.intro} />
          <TextArea name="sections" label="Sections" defaultValue={formatBlocks(props.data.sections)} rows={12} error={fe.sections} hint='Start each section with "# Title", then its text on the next lines. Up to 6 sections.' />
        </>
      )}
      {props.sectionKey === "visionMission" && (
        <>
          <TextArea name="vision" label="Vision" defaultValue={props.data.vision} rows={3} required error={fe.vision} />
          <TextArea name="mission" label="Mission points" defaultValue={props.data.mission.join("\n")} rows={6} error={fe.mission} hint="One point per line, up to 8." />
        </>
      )}
      {props.sectionKey === "whyChoose" && (
        <>
          <TextField name="title" label="Title" defaultValue={props.data.title} required error={fe.title} />
          <TextArea name="description" label="Description" defaultValue={props.data.description} rows={2} error={fe.description} />
          {fe.items && <p role="alert" className="text-sm text-red-700">{fe.items}</p>}
          <ol className="grid gap-3">
            {Array.from({ length: 8 }, (_, i) => {
              const item = props.data.items[i];
              return (
                <li key={i} className="grid gap-3 rounded-xl border border-navy-100 p-3 sm:grid-cols-[12rem_1fr]">
                  <SelectField name={`item${i}_icon`} label={`Reason ${i + 1}: icon`} options={WHY_ICONS.map((v) => ({ value: v, label: ICON_LABELS[v] }))} defaultValue={item?.icon ?? "faculty"} />
                  <TextField name={`item${i}_title`} label={`Reason ${i + 1}: title`} defaultValue={item?.title} />
                  <TextArea className="sm:col-span-2" name={`item${i}_description`} label={`Reason ${i + 1}: text`} defaultValue={item?.description} rows={2} />
                </li>
              );
            })}
          </ol>
          <p className="text-sm text-slate-600">Leave a reason&rsquo;s title and text empty to remove it.</p>
        </>
      )}
      {props.sectionKey === "contact" && (
        <>
          <TextField name="phone" label="Phone" defaultValue={props.data.phone} error={fe.phone} />
          <TextField name="email" label="Email" type="email" defaultValue={props.data.email} error={fe.email} />
          <TextArea name="address" label="Address" defaultValue={props.data.address} rows={3} error={fe.address} />
          <TextField name="hours" label="Office hours" defaultValue={props.data.hours} error={fe.hours} />
        </>
      )}
      {props.sectionKey === "social" && (
        <>
          {(["instagram", "youtube", "facebook", "telegram"] as const).map((k) => (
            <TextField key={k} name={k} type="url" label={k[0].toUpperCase() + k.slice(1)} defaultValue={props.data[k]} error={fe[k]} hint="Full link starting with https://, or leave blank to hide." />
          ))}
        </>
      )}
      {props.sectionKey === "whatsapp" && (
        <>
          <TextField name="number" label="WhatsApp number" defaultValue={props.data.number} error={fe.number} hint="10-digit mobile number. Leave blank to hide the WhatsApp button." />
          {ENQUIRY_PURPOSES.map((p) => (
            <TextArea key={p} name={`msg_${p}`} label={`Message for "${ENQUIRY_PURPOSE_LABELS[p]}"`} defaultValue={props.data.messages[p]} rows={2} required error={fe[`msg_${p}`]} />
          ))}
        </>
      )}
      <div><SubmitButton pending={pending}>Save</SubmitButton></div>
    </form>
  );
}
