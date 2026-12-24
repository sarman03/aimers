import { Stagger, StaggerItem } from "@/components/motion/motion";
import { SectionTitle } from "@/components/public-ui/heading";
import { SubscribeLink } from "@/components/features/videos/subscribe-link";
import { VideoCard } from "@/components/features/videos/video-card";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { FreeVideo } from "@/lib/content/types";

/** The first video large, with the next three beside it. */
export function FreeVideosPreview({ videos, channel }: { videos: FreeVideo[]; channel: string }) {
  if (videos.length === 0) return null;
  const [lead, ...rest] = videos;
  const side = rest.slice(0, 3);
  return (
    <section className="bg-mist py-20 sm:py-28">
      <Container>
        <SectionTitle
          title="Free guidance videos"
          description="Exam preparation, counselling and papers, explained by Armaan Sood. Free for everyone."
          action={
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/free-resources" variant="cta">See all free videos</ButtonLink>
              <SubscribeLink channel={channel} />
            </div>
          }
        />
        <Stagger className={side.length > 0 ? "mt-12 grid gap-5 lg:grid-cols-[1.5fr_1fr]" : "mt-12 max-w-3xl"}>
          <StaggerItem className="h-full"><VideoCard video={lead} large /></StaggerItem>
          {side.length > 0 && (
            <StaggerItem className="grid content-start gap-5 sm:grid-cols-3 lg:grid-cols-1 lg:content-between">
              {side.map((v) => <VideoCard key={v.id} video={v} beside />)}
            </StaggerItem>
          )}
        </Stagger>
      </Container>
    </section>
  );
}
