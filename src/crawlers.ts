import groups from "./projects.json" with { type: "json" };

// Type numbers: https://docs.discord.com/developers/components/reference
const text = (content: string) => ({ type: 10, content });
// Discord drops the whole embed over a button of another style or with an extra key.
const linkButton = (label: string, url: string) => ({ type: 2, style: 5, label, url });

const apps = groups.find((group) => group.name === "apps")!.projects;

export const discordEmbed = {
  component: {
    type: 17,
    components: [
      text(
        "# [Artur Rok](https://rokartur.com/)\nI build small, focused software. Mostly macOS apps that fix one thing the system gets wrong, and developer tools I wanted for myself.",
      ),
      {
        type: 12,
        items: [
          {
            media: { url: "https://rokartur.com/share.png" },
            description: "The Spodek arena in Katowice under the moon, dithered.",
          },
        ],
      },
      ...apps.map((app) => ({
        type: 9,
        components: [text(`**${app.name}**\n${app.description}`)],
        accessory: linkButton("Open", app.homepage ?? app.url),
      })),
      {
        type: 1,
        components: [
          linkButton("GitHub", "https://github.com/rokartur"),
          linkButton("X", "https://x.com/rokartur_"),
          linkButton("LinkedIn", "https://www.linkedin.com/in/rokartur/"),
        ],
      },
    ],
  },
};

export const projectList = groups
  .map((group) => {
    const items = group.projects.map(
      ({ name, url, description }) =>
        `<li><a href="${url}">${name}</a>: ${description.replaceAll("<", "&lt;")}</li>`,
    );
    return `<h2>${group.name}</h2><ul>${items.join("")}</ul>`;
  })
  .join("");
