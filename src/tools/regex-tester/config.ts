export interface RegexOptions {
  pattern: string;
  flags: string;
  replacement: string;
  replaceMode: boolean;
}

export const DEFAULT_REGEX_OPTIONS: RegexOptions = {
  pattern: "(\\w+)@(\\w+)\\.(\\w+)",
  flags: "gm",
  replacement: "$1 at $2 dot $3",
  replaceMode: false,
};

export const SAMPLE_REGEX_INPUT = `Contact us:
alice@example.com
bob@test.org
`;
