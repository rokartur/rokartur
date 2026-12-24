import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

// GitHub lets a homepage be a bare host (`rscode.app`). A link needs a protocol.
function normalizeHomepage(homepage) {
  if (homepage == null || homepage === "") return homepage;
  if (/^[a-z][a-z\d+.-]*:/i.test(homepage)) return homepage;
  if (homepage.startsWith("//")) return `https:${homepage}`;
  return `https://${homepage}`;
}

// README.md decides what the site lists: "#### group", then "- [repo name](link) - description".
const groups = [];
for (const line of readFileSync(new URL("../README.md", import.meta.url), "utf8").split("\n")) {
  const heading = line.match(/^#### (.+)$/);
  if (heading) groups.push({ name: heading[1], projects: [] });
  if (line.startsWith("- ")) {
    const [, name, description] = line.match(/^- \[(.+?)\]\(.+?\) - (.+)$/);
    groups.at(-1).projects.push({ name, description: description.replaceAll("`", "") });
  }
}
const projects = groups.flatMap((group) => group.projects);

const query = `{user(login:"rokartur"){
  contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}
  ${projects.map((project, i) => `p${i}:repository(name:${JSON.stringify(project.name)}){url homepageUrl stargazerCount}`).join("\n  ")}
}}`;
const user = JSON.parse(
  execFileSync("gh", ["api", "graphql", "-f", `query=${query}`, "--jq", ".data.user"], {
    encoding: "utf8",
  }),
);
const calendar = user.contributionsCollection.contributionCalendar;

projects.forEach((project, i) => {
  const repo = user[`p${i}`];
  project.url = repo.url;
  project.homepage = normalizeHomepage(repo.homepageUrl) || null;
  project.stars = repo.stargazerCount;
});
writeFileSync(
  new URL("../src/projects.json", import.meta.url),
  `${JSON.stringify(groups, null, 2)}\n`,
);
console.log(`${projects.length} projects: ${projects.map((project) => project.name).join(", ")}`);
const LEVELS = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];

const weeks = calendar.weeks.map((week) =>
  week.contributionDays.map((day) => ({
    date: day.date,
    count: day.contributionCount,
    level: LEVELS.indexOf(day.contributionLevel),
  })),
);
writeFileSync(
  new URL("../src/contributions.json", import.meta.url),
  `${JSON.stringify({ total: calendar.totalContributions, weeks }, null, 2)}\n`,
);
console.log(
  `${calendar.totalContributions} contributions, ${weeks[0][0].date} to ${weeks.at(-1).at(-1).date}`,
);
