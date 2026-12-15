import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export type AgentScope = "project" | "user" | "workspace";
export type AgentFormat = "claude" | "copilot";

export interface CustomAgentDefinition {
  id: string;
  name: string;
  description: string;
  instructions: string;
  scope: AgentScope;
  source: string;
  format: AgentFormat;
  configured: boolean;
}

interface AgentDirectory {
  directory: string;
  scope: Exclude<AgentScope, "project">;
  source: string;
  format: AgentFormat;
  fileSuffix: ".agent.md" | ".md";
}

function isMissingDirectory(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    error.code === "ENOENT";
}

function readFrontmatterValue(frontmatter: string, key: string): string | null {
  const line = frontmatter.split(/\r?\n/).find((item) => item.startsWith(`${key}:`));
  if (!line) return null;
  const value = line.slice(key.length + 1).trim();
  return value.replace(/^(['"])(.*)\1$/, "$2");
}

function toAgentId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function parseCustomAgent(
  content: string,
  source: Pick<AgentDirectory, "scope" | "source" | "format">,
): CustomAgentDefinition {
  const match = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)([\s\S]*)$/);
  if (!match) throw new Error(`Definição de agente inválida em ${source.source}: falta o frontmatter.`);

  const name = readFrontmatterValue(match[1], "name");
  if (!name) throw new Error(`Definição de agente inválida em ${source.source}: falta o campo name.`);

  const description = readFrontmatterValue(match[1], "description") ??
    "Agente personalizado sem descrição.";
  const instructions = match[2].replace(/<!--[\s\S]*?-->/g, "").trim();
  const isPlaceholder = /^(define|describe) what this custom agent does\b/i.test(instructions) ||
    /^(define|describe) what this custom agent does\b/i.test(description);

  return {
    id: `${source.scope}-${source.format}-${toAgentId(name)}`,
    name,
    description,
    instructions: isPlaceholder ? "" : instructions,
    scope: source.scope,
    source: source.source,
    format: source.format,
    configured: !isPlaceholder && instructions.length > 0,
  };
}

export async function discoverCustomAgents(
  workspaceRoot = resolve(process.cwd(), ".."),
  userHome = homedir(),
  copilotHome = process.env.COPILOT_HOME ?? join(userHome, ".copilot"),
): Promise<CustomAgentDefinition[]> {
  const directories: AgentDirectory[] = [
    {
      directory: join(copilotHome, "agents"),
      scope: "user",
      source: "Perfil do usuário · Copilot",
      format: "copilot",
      fileSuffix: ".agent.md",
    },
    {
      directory: join(userHome, ".claude", "agents"),
      scope: "user",
      source: "Perfil do usuário · Claude",
      format: "claude",
      fileSuffix: ".md",
    },
    {
      directory: join(workspaceRoot, ".github", "agents"),
      scope: "workspace",
      source: "Workspace · Copilot",
      format: "copilot",
      fileSuffix: ".agent.md",
    },
    {
      directory: join(workspaceRoot, ".claude", "agents"),
      scope: "workspace",
      source: "Workspace · Claude",
      format: "claude",
      fileSuffix: ".md",
    },
  ];
  const agents: CustomAgentDefinition[] = [];

  for (const source of directories) {
    let entries;
    try {
      entries = await readdir(source.directory, { withFileTypes: true });
    } catch (error) {
      if (isMissingDirectory(error)) continue;
      throw new Error(`Não foi possível ler ${source.source}: ${String(error)}`);
    }

    for (const entry of entries.filter((item) => item.isFile() && item.name.endsWith(source.fileSuffix))) {
      const filePath = join(source.directory, entry.name);
      let content: string;
      try {
        content = await readFile(filePath, "utf8");
      } catch (error) {
        throw new Error(`Não foi possível carregar o agente ${filePath}: ${String(error)}`);
      }
      agents.push(parseCustomAgent(content, source));
    }
  }

  return agents.sort((left, right) => left.name.localeCompare(right.name));
}
