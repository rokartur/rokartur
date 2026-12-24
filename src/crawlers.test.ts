import { expect, it } from "vite-plus/test";
import { discordEmbed } from "./crawlers.ts";

it("fits the 3,000 bytes Discord reads, or no embed shows at all", () => {
  const bytes = new TextEncoder().encode(JSON.stringify(discordEmbed)).length;
  expect(bytes).toBeLessThanOrEqual(3000);
});
