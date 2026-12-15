/**
 * Which requests under /.well-known are asked of the Worker.
 *
 * The site's pages are plain files. Cloudflare asks the Worker first only
 * for the paths the built config lists (`assets.run_worker_first`), and
 * answers every other path from the files: with the file, or with the 404
 * page where there is none. A rule that begins with `!` leaves its paths to
 * the files, and outranks every rule that hands them to the Worker.
 *
 * Blume writes the list, and leaves all of /.well-known to the files with
 * one such rule, since it writes a few documents there whose headers only a
 * file is given. But one address there is the world's: Kotako's key for the
 * post office is worked out from a secret, and is no file. Under Blume's
 * rule the world was never asked for it, and whoever came for the key was
 * shown the 404 page.
 *
 * So that rule gives way here to one for each thing a build really left in
 * the folder, and every other address under /.well-known is asked of the
 * Worker, as the rest of the site is.
 */

/** The folder, as a request names it. */
const FOLDER = "/.well-known";

/** Blume's rule, which leaves everything in the folder to the files. */
const ALL_OF_IT = `!${FOLDER}/*`;

/** Every character that means something in a pattern, and nothing in a rule. */
const MEANS_SOMETHING = /[$()+.?[\\\]^{|}]/gu;

/** One thing a build left in the folder. */
export interface Left {
  /** Whether it is a folder of files, and not a file. */
  folder: boolean;
  name: string;
}

/** The rule that leaves one of them to the files. */
const ruleFor = ({ folder, name }: Left): string =>
  `!${FOLDER}/${name}${folder ? "/*" : ""}`;

/**
 * The rules with Blume's exchanged for one for each thing in the folder, in
 * the order of their names. Rules without Blume's come back as they were.
 */
export const openWellKnown = (
  rules: readonly string[],
  left: readonly Left[]
): string[] =>
  rules.flatMap((rule) =>
    rule === ALL_OF_IT ? left.map(ruleFor).toSorted() : [rule]
  );

/** Whether a rule takes in a path. Its `*` stands for any run of characters. */
const takesIn = (rule: string, path: string): boolean =>
  new RegExp(
    `^${rule.replaceAll(MEANS_SOMETHING, String.raw`\$&`).replaceAll("*", ".*")}$`,
    "u"
  ).test(path);

/**
 * Whether a path is asked of the Worker first: a rule hands it over, and no
 * rule leaves it to the files.
 */
export const reachesWorker = (
  rules: readonly string[],
  path: string
): boolean => {
  const left = rules.filter((rule) => rule.startsWith("!"));
  const handed = rules.filter((rule) => !rule.startsWith("!"));

  return (
    handed.some((rule) => takesIn(rule, path)) &&
    !left.some((rule) => takesIn(rule.slice(1), path))
  );
};
