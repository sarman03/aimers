/** Every public route with the text its <h1> must contain. Each page task appends its routes. */
export const SMOKE_ROUTES: { path: string; heading: RegExp }[] = [
  { path: "/login", heading: /student login/i },
  { path: "/register", heading: /register/i },
  { path: "/", heading: /aim higher/i },
];
