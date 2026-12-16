import { Hero } from "@/components/features/home/hero";
import { ExamCategories } from "@/components/features/home/exam-categories";
import { FeaturedCourses } from "@/components/features/home/featured-courses";
import { WhyChoose } from "@/components/features/home/why-choose";
import { AboutPreview } from "@/components/features/home/about-preview";
import { FacultyPreview } from "@/components/features/home/faculty-preview";
import { ResultsPreview } from "@/components/features/home/results-preview";
import { FreeResourcesPreview } from "@/components/features/home/free-resources-preview";
import { EnquirySection } from "@/components/features/home/enquiry-section";
import { JsonLd } from "@/components/seo/json-ld";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { listFaculty, listTestimonials } from "@/lib/content/people";
import { listFreeResources } from "@/lib/content/resources";
import { getSiteContent } from "@/lib/content/site-content";
import { buildMetadata, organizationJsonLd } from "@/lib/seo";

export const metadata = buildMetadata({ path: "/" });

export default async function HomePage() {
  const [hero, about, visionMission, whyChoose, contact, categories, courses, faculty, testimonials, resources] = await Promise.all([
    getSiteContent("hero"),
    getSiteContent("about"),
    getSiteContent("visionMission"),
    getSiteContent("whyChoose"),
    getSiteContent("contact"),
    listExamCategories(),
    listCourses(),
    listFaculty(),
    listTestimonials({ limit: 3 }),
    listFreeResources(),
  ]);

  return (
    <>
      <JsonLd data={organizationJsonLd()} />
      <Hero hero={hero} categories={categories} />
      <ExamCategories categories={categories} />
      <FeaturedCourses courses={courses.slice(0, 6)} />
      <WhyChoose content={whyChoose} />
      <AboutPreview about={about} visionMission={visionMission} />
      <FacultyPreview faculty={faculty.slice(0, 4)} />
      <ResultsPreview testimonials={testimonials} />
      <FreeResourcesPreview resources={resources.slice(0, 4)} />
      <EnquirySection contact={contact} />
    </>
  );
}
