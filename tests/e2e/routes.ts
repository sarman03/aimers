/** Every public route with the text its <h1> must contain. Each page task appends its routes. */
export const SMOKE_ROUTES: { path: string; heading: RegExp }[] = [
  { path: "/login", heading: /student login/i },
  { path: "/register", heading: /register/i },
  { path: "/", heading: /aim higher/i },
  { path: "/courses", heading: /all courses/i },
  { path: "/exams/pau-cet", heading: /pau cet/i },
  { path: "/courses/pau-cet-complete-course-2027", heading: /pau cet complete course 2027/i },
  { path: "/faculty", heading: /our faculty/i },
  { path: "/faculty/armaan-sood", heading: /armaan sood/i },
];
