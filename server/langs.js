// The programming languages a learner can choose. Lesson ids, pages and hidden bugs are shared;
// the code, explanations and checks differ per language.
export const LANGS = {
  ts: {
    id: 'ts',
    label: 'TypeScript',
    short: 'TS',
    file: 'lesson.spec.ts',
    monaco: 'typescript',
    runner: 'Playwright Test',
    testWord: 'test',
  },
  python: {
    id: 'python',
    label: 'Python',
    short: 'Python',
    file: 'test_lesson.py',
    monaco: 'python',
    runner: 'pytest + pytest-playwright',
    testWord: 'test',
  },
  csharp: {
    id: 'csharp',
    label: 'C#',
    short: 'C#',
    file: 'LessonTests.cs',
    monaco: 'csharp',
    runner: 'NUnit + Microsoft.Playwright.NUnit',
    testWord: 'test',
  },
};

export const LANG_IDS = Object.keys(LANGS);
export const isLang = (x) => Object.hasOwn(LANGS, x);

/** progress.json key for a lesson: TypeScript keeps the plain id so existing progress still counts. */
export const progressKey = (lang, id) => (lang === 'ts' ? id : `${lang}:${id}`);
