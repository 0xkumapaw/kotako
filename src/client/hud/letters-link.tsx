import { LETTERS } from "../routes.ts";
import { MarkLink } from "./mark-link.tsx";

/** An envelope, printed solid to sit beside the marks of GitHub and X. */
const MARK =
  "M1.8 4h20.4c.6 0 1.1.3 1.4.8L12 13 .4 4.8C.7 4.3 1.2 4 1.8 4ZM0 7.2l12 8.4 12-8.4v11c0 1-.8 1.8-1.8 1.8H1.8C.8 20 0 19.2 0 18.2Z";

/** The way to the post office, where Kotako's letters can be read. */
export const LettersLink = () => (
  <MarkLink href={LETTERS.href} label={LETTERS.label} mark={MARK} />
);
