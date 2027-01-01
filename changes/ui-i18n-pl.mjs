// Build-time UI localization patch (UI-I18N-PL).
// Surgically replaces remaining hardcoded English UI literals
// (Tabular Review / Tabular Reviews, Add Subfolder, Add Documents) with Polish.
// Easily reversible: remove this script and its invocation in patron.yml / guard.mjs
// once upstream translates these strings.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const RULES = [
  {
    file: 'frontend/src/app/components/projects/ProjectPage.tsx',
    find: '                        <FolderPlus className="h-3.5 w-3.5" />\n                        Add Subfolder\n',
    replace: '                        <FolderPlus className="h-3.5 w-3.5" />\n                        Dodaj podfolder\n',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/projects/ProjectPage.tsx',
    find: '                        <Upload className="h-3.5 w-3.5" />\n                        Add Documents\n',
    replace: '                        <Upload className="h-3.5 w-3.5" />\n                        Dodaj dokumenty\n',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/projects/ProjectPageParts.tsx',
    find: '                                    : "Tabular Reviews"}\n',
    replace: '                                    : "Przeglądy tabelaryczne"}\n',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/projects/ProjectPageParts.tsx',
    find: '                        Tabular Review\n                    </button>',
    replace: '                        Przegląd tabelaryczny\n                    </button>',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/AddColumnModal.tsx',
    find: '                        <span>Tabular Review</span>',
    replace: '                        <span>Przegląd tabelaryczny</span>',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/AddNewTRModal.tsx',
    find: '<span>Tabular Reviews</span>',
    replace: '<span>Przeglądy tabelaryczne</span>',
    count: 2,
  },
  {
    file: 'frontend/src/app/components/tabular/TRTable.tsx',
    find: '                        <p className="text-2xl font-medium font-serif text-gray-900">\n                            Tabular Review\n                        </p>',
    replace: '                        <p className="text-2xl font-medium font-serif text-gray-900">\n                            Przegląd tabelaryczny\n                        </p>',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/TRTable.tsx',
    find: '                                <Upload className="h-3.5 w-3.5" />\n                                Add Documents\n                            </button>',
    replace: '                                <Upload className="h-3.5 w-3.5" />\n                                Dodaj dokumenty\n                            </button>',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/TabularReviewView.tsx',
    find: '                                    Tabular Reviews\n                                </button>',
    replace: '                                    Przeglądy tabelaryczne\n                                </button>',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/TabularReviewView.tsx',
    find: '                                Tabular Reviews\n                            </button>',
    replace: '                                Przeglądy tabelaryczne\n                            </button>',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/TabularReviewView.tsx',
    find: 'reviewTitle: review?.title || "Tabular Review",',
    replace: 'reviewTitle: review?.title || "Przegląd tabelaryczny",',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/TabularReviewView.tsx',
    find: '                        <MessageSquare className="h-3.5 w-3.5" />\n                        Assistant in Tabular Review\n                    </button>',
    replace: '                        <MessageSquare className="h-3.5 w-3.5" />\n                        Asystent w przeglądzie tabelarycznym\n                    </button>',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/TabularReviewView.tsx',
    find: '                                    <Upload className="h-3.5 w-3.5" />\n                                    Add Documents\n                                </button>',
    replace: '                                    <Upload className="h-3.5 w-3.5" />\n                                    Dodaj dokumenty\n                                </button>',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/TabularReviewView.tsx',
    find: '                        "Tabular Reviews",\n                        ...(review ? [review.title || "Untitled Review"] : []),\n                        "Add Documents",',
    replace: '                        "Przeglądy tabelaryczne",\n                        ...(review ? [review.title || "Untitled Review"] : []),\n                        "Dodaj dokumenty",',
    count: 2,
  },
  {
    file: 'frontend/src/app/components/tabular/TabularReviewView.tsx',
    find: '                    "Tabular Reviews",\n                    review?.title || "Untitled Review",',
    replace: '                    "Przeglądy tabelaryczne",\n                    review?.title || "Untitled Review",',
    count: 1,
  },
  {
    file: 'frontend/src/app/components/tabular/exportToExcel.ts',
    find: '.slice(0, 80) || "Tabular Review"',
    replace: '.slice(0, 80) || "Przegląd tabelaryczny"',
    count: 1,
  },
];

function occurrences(text, needle) {
  let count = 0;
  let idx = 0;
  while ((idx = text.indexOf(needle, idx)) !== -1) {
    count++;
    idx += needle.length;
  }
  return count;
}

export function applyUiI18nPl(root, { strict = false } = {}) {
  const base = resolve(root);
  const byFile = new Map();
  for (const rule of RULES) {
    if (!byFile.has(rule.file)) byFile.set(rule.file, []);
    byFile.get(rule.file).push(rule);
  }

  let applied = 0;
  let skipped = 0;

  for (const [rel, rules] of byFile) {
    const full = join(base, rel);
    let text = readFileSync(full, 'utf8');
    let changed = false;

    for (const rule of rules) {
      const found = occurrences(text, rule.find);
      if (found === rule.count) {
        text = text.replaceAll(rule.find, rule.replace);
        applied += found;
        changed = true;
      } else if (!strict && found === 0) {
        skipped++;
        console.log(`[ui-i18n-pl] skipped (already updated upstream): ${rel}`);
      } else {
        throw new Error(
          `[ui-i18n-pl] expected ${rule.count} occurrence(s) in ${rel}, found ${found}`,
        );
      }
    }

    if (changed) writeFileSync(full, text);
  }

  return { applied, skipped };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const target = process.argv[2];
  const strict = process.argv.includes('--strict');
  if (!target) {
    console.error('Usage: node changes/ui-i18n-pl.mjs <patron-dir> [--strict]');
    process.exit(1);
  }
  const { applied, skipped } = applyUiI18nPl(target, { strict });
  console.log(`[ui-i18n-pl] applied ${applied} replacement(s), skipped ${skipped}.`);
}
