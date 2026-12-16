import { Eye, Target } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { SiteContentMap } from "@/lib/content/site-content";

type Props = { about: SiteContentMap["about"]; visionMission: SiteContentMap["visionMission"] };

export function AboutPreview({ about, visionMission }: Props) {
  return (
    <section className="bg-navy-950 py-16 text-white sm:py-20">
      <Container className="grid gap-10 lg:grid-cols-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Who we are</p>
          <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">About Aimers</h2>
          <p className="mt-4 text-navy-100">{about.intro}</p>
          <ButtonLink href="/about" variant="outline-light" className="mt-6">Read our story</ButtonLink>
        </div>
        <div className="grid gap-5">
          <div className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
            <h3 className="flex items-center gap-2 text-lg font-bold text-gold-300"><Eye className="h-5 w-5" /> Our vision</h3>
            <p className="mt-2 text-sm text-navy-100">{visionMission.vision}</p>
          </div>
          <div className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
            <h3 className="flex items-center gap-2 text-lg font-bold text-gold-300"><Target className="h-5 w-5" /> Our mission</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-navy-100">
              {visionMission.mission.map((m) => <li key={m}>{m}</li>)}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}
