import { Hero } from "@/components/features/home/hero";
import { ExamCategories } from "@/components/features/home/exam-categories";
import { FeaturedCourses } from "@/components/features/home/featured-courses";
import { WhyChoose } from "@/components/features/home/why-choose";
import { AboutPreview } from "@/components/features/home/about-preview";
import { FacultyPreview } from "@/components/features/home/faculty-preview";
import { FreeResourcesPreview } from "@/components/features/home/free-resources-preview";
import { FreeVideosPreview } from "@/components/features/home/free-videos-preview";
import { EnquirySection } from "@/components/features/home/enquiry-section";
import { ExamStrip } from "@/components/features/home/exam-strip";
import { FaqPreview } from "@/components/features/home/faq-preview";
import { StudentReviews } from "@/components/features/home/student-reviews";
import { HowItWorks } from "@/components/features/home/how-it-works";
import { JsonLd } from "@/components/seo/json-ld";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { listFaculty, listTestimonials } from "@/lib/content/people";
import { listFaqs, listFreeResources, listFreeVideos } from "@/lib/content/resources";
import { getSiteContent } from "@/lib/content/site-content";
import { buildMetadata, organizationJsonLd } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Fateh Batch 2027: PAU CET, BSET & PPMET Online Coaching in Punjab",
  description: "Live and recorded classes, tests and personal mentorship for PAU CET, BSET, PPMET and nursing entrance exams 2027. Classes start 12 January 2027.",
  path: "/",
});

export default async function HomePage() {
  const [hero, about, visionMission, whyChoose, contact, categories, courses, faculty, resources, faqs, reviews, videos, social] = await Promise.all([
    getSiteContent("hero"),
    getSiteContent("about"),
    getSiteContent("visionMission"),
    getSiteContent("whyChoose"),
    getSiteContent("contact"),
    listExamCategories(),
    listCourses(),
    listFaculty(),
    listFreeResources(),
    listFaqs(),
    listTestimonials(),
    listFreeVideos(),
    getSiteContent("social"),
  ]);
  const [founder = null, ...team] = faculty;
  const counts = [
    { label: categories.length === 1 ? "Exam covered" : "Exams covered", value: categories.length },
    { label: courses.length === 1 ? "Course" : "Courses", value: courses.length },
    { label: resources.length + videos.length === 1 ? "Free resource" : "Free resources", value: resources.length + videos.length },
  ];

  return (
    <>
      <JsonLd data={organizationJsonLd()} />
      <Hero hero={hero} categories={categories} />
      <ExamStrip categories={categories} highlights={hero.highlights} />
      <FeaturedCourses courses={courses.slice(0, 6)} />
      <HowItWorks />
      <StudentReviews reviews={reviews} />
      <ExamCategories categories={categories} courses={courses} />
      <FreeVideosPreview videos={videos} channel={social.youtube} />
      <WhyChoose content={whyChoose} />
      <AboutPreview about={about} visionMission={visionMission} founder={founder} counts={counts} />
      <FacultyPreview faculty={team.slice(0, 5)} />
      <FreeResourcesPreview resources={resources.slice(0, 4)} />
      <FaqPreview faqs={faqs.slice(0, 4)} />
      <EnquirySection contact={contact} />
    </>
  );
}
