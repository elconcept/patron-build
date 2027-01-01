// Build-time frontend tweak (CLOUD-CONSENT-UI).
// Reflects global Operator cloud consent (PATRON_ALLOW_PRIVILEGED_CLOUD=true) in the
// per-case "Model chmurowy" checkbox so it never shows unchecked while the global banner
// announces that cloud models are allowed. Preserves exact upstream per-case opt-in
// behavior when PATRON_ALLOW_PRIVILEGED_CLOUD=false.
// Easily reversible: remove this script and its invocation in patron.yml / guard.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const TARGET_FILE = 'frontend/src/app/components/projects/ProjectPage.tsx';

const STEPS = [
  {
    name: 'import useEgressConfig',
    find: 'import { t } from "@/i18n";\n',
    replace: 'import { t } from "@/i18n";\nimport { useEgressConfig } from "@/hooks/useEgressConfig";\n',
  },
  {
    name: 'read global privileged_cloud flag',
    find: 'export function ProjectPage({ projectId, initialTab = "documents" }: Props) {\n    const [project, setProject] = useState<PATRONProject | null>(null);\n',
    replace:
      'export function ProjectPage({ projectId, initialTab = "documents" }: Props) {\n' +
      '    const { config: egressConfig } = useEgressConfig();\n' +
      '    const globalPrivilegedCloudAllowed = egressConfig?.privileged_cloud.allowed === true;\n' +
      '    const [project, setProject] = useState<PATRONProject | null>(null);\n',
  },
  {
    name: 'guard handleCloudConsentToggle',
    find: '    async function handleCloudConsentToggle() {\n        if (!project) return;\n',
    replace:
      '    async function handleCloudConsentToggle() {\n' +
      '        if (!project || globalPrivilegedCloudAllowed) return;\n',
  },
  {
    name: 'reflect global cloud consent on checkbox',
    find:
      '                        {project.is_owner && (\n' +
      '                            <label\n' +
      '                                className="flex items-center gap-1.5 text-xs text-gray-600 select-none cursor-pointer mr-2 whitespace-nowrap"\n' +
      '                                title={t("projects.cloudConsentHint")}\n' +
      '                            >\n' +
      '                                <input\n' +
      '                                    type="checkbox"\n' +
      '                                    checked={!!project.cloud_consent}\n' +
      '                                    onChange={handleCloudConsentToggle}\n' +
      '                                    className="h-3 w-3 rounded border-gray-300 cursor-pointer accent-black"\n' +
      '                                />\n' +
      '                                {t("projects.cloudConsentLabel")}\n' +
      '                            </label>\n' +
      '                        )}',
    replace:
      '                        {project.is_owner && (\n' +
      '                            <label\n' +
      '                                className={`flex items-center gap-1.5 text-xs text-gray-600 select-none mr-2 whitespace-nowrap ${globalPrivilegedCloudAllowed ? "cursor-default opacity-80" : "cursor-pointer"}`}\n' +
      '                                title={\n' +
      '                                    globalPrivilegedCloudAllowed\n' +
      '                                        ? "Modele chmurowe są dozwolone globalnie przez Operatora (PATRON_ALLOW_PRIVILEGED_CLOUD=true). Aby sterować zgodą osobno dla każdej sprawy, ustaw PATRON_ALLOW_PRIVILEGED_CLOUD=false."\n' +
      '                                        : t("projects.cloudConsentHint")\n' +
      '                                }\n' +
      '                            >\n' +
      '                                <input\n' +
      '                                    type="checkbox"\n' +
      '                                    data-testid="project-cloud-consent"\n' +
      '                                    checked={globalPrivilegedCloudAllowed || !!project.cloud_consent}\n' +
      '                                    disabled={globalPrivilegedCloudAllowed}\n' +
      '                                    onChange={handleCloudConsentToggle}\n' +
      '                                    className="h-3 w-3 rounded border-gray-300 cursor-pointer accent-black disabled:cursor-default"\n' +
      '                                />\n' +
      '                                {t("projects.cloudConsentLabel")}\n' +
      '                            </label>\n' +
      '                        )}',
  },
];

export function applyCloudConsentUi(root, { strict = false } = {}) {
  const full = join(resolve(root), TARGET_FILE);
  let text = readFileSync(full, 'utf8');
  let applied = 0;
  let skipped = 0;

  for (const step of STEPS) {
    if (text.includes(step.replace)) {
      if (strict) {
        throw new Error(`[cloud-consent-ui] already applied (${step.name}) in ${TARGET_FILE}`);
      }
      skipped++;
    } else if (text.includes(step.find)) {
      text = text.replace(step.find, step.replace);
      applied++;
    } else {
      throw new Error(`[cloud-consent-ui] anchor not found (${step.name}) in ${TARGET_FILE}`);
    }
  }

  if (applied > 0) writeFileSync(full, text);
  return { applied, skipped };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const target = process.argv[2];
  const strict = process.argv.includes('--strict');
  if (!target) {
    console.error('Usage: node changes/cloud-consent-ui.mjs <patron-dir> [--strict]');
    process.exit(1);
  }
  const { applied, skipped } = applyCloudConsentUi(target, { strict });
  console.log(`[cloud-consent-ui] applied ${applied} step(s), skipped ${skipped}.`);
}
