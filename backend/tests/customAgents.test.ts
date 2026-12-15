import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { discoverCustomAgents, parseCustomAgent } from "../src/customAgents.js";

test("custom agent metadata and instructions are parsed without exposing tools", () => {
  const agent = parseCustomAgent(
    "---\nname: Peeta\ndescription: A village helper\n tools: [shell]\n---\n" +
      "Help residents with their goals.\n<!-- ignored comment -->",
    {
      scope: "workspace",
      source: "Workspace · Copilot",
      format: "copilot",
    },
  );

  assert.equal(agent.id, "workspace-copilot-peeta");
  assert.equal(agent.description, "A village helper");
  assert.equal(agent.instructions, "Help residents with their goals.");
  assert.equal(agent.configured, true);
});

test("template agent files are listed as needing configuration", () => {
  const agent = parseCustomAgent(
    "---\nname: anakin\ndescription: Describe what this custom agent does and when to use it.\n---\n" +
      "Define what this custom agent does, including its behavior.",
    {
      scope: "user",
      source: "Perfil do usuário · Copilot",
      format: "copilot",
    },
  );

  assert.equal(agent.configured, false);
  assert.equal(agent.instructions, "");
});

test("custom agents are discovered from user and workspace directories", async (context) => {
  const root = await mkdtemp(join(tmpdir(), "vila-agent-discovery-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const workspace = join(root, "workspace");
  const userHome = join(root, "user");
  const userAgents = join(userHome, ".copilot", "agents");
  const workspaceAgents = join(workspace, ".github", "agents");
  const claudeAgents = join(workspace, ".claude", "agents");
  await mkdir(userAgents, { recursive: true });
  await mkdir(workspaceAgents, { recursive: true });
  await mkdir(claudeAgents, { recursive: true });
  await writeFile(
    join(userAgents, "personal.agent.md"),
    "---\nname: Personal\ndescription: User agent\n---\nUser instructions",
  );
  await writeFile(
    join(workspaceAgents, "project.agent.md"),
    "---\nname: Project\ndescription: Workspace agent\n---\nWorkspace instructions",
  );
  await writeFile(
    join(claudeAgents, "helper.md"),
    "---\nname: Helper\ndescription: Claude agent\n---\nClaude instructions",
  );

  const agents = await discoverCustomAgents(
    workspace,
    userHome,
    join(userHome, ".copilot"),
  );

  assert.deepEqual(agents.map((agent) => [agent.name, agent.scope]), [
    ["Helper", "workspace"],
    ["Personal", "user"],
    ["Project", "workspace"],
  ]);
});
