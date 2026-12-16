/** Every public route with the text its <h1> must contain. Each page task appends its routes. */
export const SMOKE_ROUTES: { path: string; heading: RegExp }[] = [
  { path: "/login", heading: /student login/i },
  { path: "/register", heading: /create your account/i },
  { path: "/", heading: /aim higher/i },
  { path: "/courses", heading: /all courses/i },
  { path: "/exams/pau-cet", heading: /pau cet/i },
  { path: "/courses/pau-cet-complete-course-2027", heading: /pau cet complete course 2027/i },
  { path: "/faculty/armaan-sood", heading: /armaan sood/i },
  { path: "/about", heading: /about aimers/i },
  { path: "/free-resources", heading: /free resources/i },
  { path: "/test-series", heading: /test series/i },
  { path: "/study-material", heading: /study material/i },
  { path: "/faq", heading: /frequently asked questions/i },
  { path: "/contact", heading: /contact us/i },
  { path: "/privacy", heading: /privacy policy/i },
  { path: "/terms", heading: /terms/i },
  { path: "/refund-policy", heading: /refund/i },
];
