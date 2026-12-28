// 문법 가이드의 영어 글. 규칙은 ko-guide.ts와 같다(`코드`는 백틱).

import type { koGuideSteps } from "./ko-guide.ts";

export const enGuideSteps: typeof koGuideSteps = {
  items: {
    title: "Items and picking",
    body: [
      "A wildcard is a list of candidates, called items. Each line (a row in List view) is one item.",
      "Expanding a wildcard picks as many items as its count, in proportion to their weights and without repeats, then joins them with the separator in the order they were picked. A blank weight means 1, and 0 means the item is never picked.",
      "The order of the items doesn't affect the result. You can drag them around and the same seed still gives the same result.",
    ],
    captions: {
      tripled: "black hair comes up 3 times as often as each of the others (`3*` is how Text view writes a weight)",
    },
  },
  count: {
    title: "Count and separator",
    body: [
      "Set the count (minimum to maximum) and the separator at the top of the editor. The defaults are 1–1 and `, `.",
      "If the count is larger than the number of items, every item is picked.",
    ],
    captions: {
      joined: "Picks 1 to 3 items and joins them with `, `",
    },
  },
  choice: {
    title: "Inline choices { | }",
    body: [
      "`{a|b|c}` picks one option (all equally likely if you don't set weights). Use it for small variations that don't need a wildcard of their own. To give options different odds, see step 6.",
      "Options can be empty: `{|smile}` gives nothing half of the time. You can put choices and references inside a choice.",
    ],
    captions: {
      cleaned: "When the empty option is picked, the leftover `, ,` is cleaned up at the end",
      nested: "Nested: wavy and curly are 1/4 each",
    },
  },
  reference: {
    title: "References ${name}",
    body: [
      "Type `${` to open autocomplete (your wildcards, then favorites, then Explore). Your pick becomes a chip with the wildcard's name. Click the chip to open that wildcard.",
      "You can also type the name yourself. When you save, it is matched to your wildcard with the same name (ignoring case). If you don't have one, you'll be asked to choose.",
      "If you pick someone else's wildcard, you confirm the import first, and then it is copied into your wildcards along with everything it depends on. Later changes by the original author won't affect your copy.",
    ],
  },
  spread: {
    title: "Spread",
    body: [
      "When an item is nothing but a single reference (a row with only a chip in List view), it has a Spread checkbox.",
      "When it is off (the default), the whole referenced wildcard counts as one candidate. When it is on, the items of that wildcard join this list as candidates. Spread items use their own weights, and the count and separator of that wildcard are ignored.",
    ],
    captions: {
      candidates: "With spread there are 4 candidates (bald + 3 hair colors). Without it there are 2 (bald, or one hair color)",
    },
  },
  altWeights: {
    title: "Option weights {3*a|b}",
    body: [
      "Write `number*` (a whole number) at the very start of an option to set its share. `{3*silver|platinum}` means silver 3 : platinum 1. Options without a weight count as 1, and `0*` is never picked.",
      "In List view, click the ⚖ button to the right of an item with choices to see a weight box and the odds for each option. Enter a number and the `3*` notation is written for you.",
      "Weights are whole numbers from 0 to 1,000,000. Decimals (`1.5*`) and setting every option to 0 are errors. With a space in front, as in `{ 3*a}`, it is plain text, not a weight. To start an option with the literal text `3*x`, write `{1*3*x}`.",
      "Impact Pack's `{3::a|b}` notation isn't used here (`::` conflicts with NAI emphasis). If you write it, the editor suggests `3*` instead. If you use the same set of options in several places, it's better to make it a wildcard and set item weights.",
    ],
    captions: {
      zero: "frown has weight 0, so it never appears",
      byItems: "Item weights in a wildcard give the same ratio (useful when you reuse it in several places)",
    },
  },
  escape: {
    title: "Literal characters (escaping)",
    body: [
      "Put `\\` before `{` `}` `$` `\\` to output the character itself. Inside a choice, `\\|` works too.",
      "Any other backslash stays as it is. You don't need to change ComfyUI parentheses `\\(` `\\)` or the tag `\\m/`.",
      "A row (or a line in Text view) that starts with `#` is a comment. It is never picked and never appears in results. To start with a literal `#` (as in the tag `#compass`), write `\\#`. A `#` anywhere else is plain text.",
    ],
    captions: {
      emoticon: "The emoticon `:|` with its vertical bar, inside a choice",
      comment: "The comment line isn't a candidate. `\\#compass` gives the literal text `#compass`",
    },
    commentLine: "# hair colors (comment)",
  },
  textView: {
    title: "Text view",
    body: [
      "Use it to edit everything at once, one item per line. `3* red hair` has weight 3, `*` alone is an empty item, and `* 3*x` is the literal text `3*x` with no weight. Blank lines aren't items (the old `3::` notation is now kept as plain text).",
      "When you go back to List view, the lines are compared: unchanged lines, and lines edited in place, keep their item IDs. Item IDs are part of how seeds work, so editing one line doesn't change what the other lines pick.",
      "Press Ctrl+S to save. Unsaved changes are kept as a draft in this browser.",
    ],
    captions: {
      emptyItem: "The empty item (`*`) acts as a \"nothing\" option",
    },
  },
  colors: {
    title: "Editor colors",
    body: [
      "The choice symbols `{` `|` `}` change color at each level (1 orange, 2 green, 3 blue, then repeating from level 4). Matching braces have the same color.",
      "References appear as chips with the wildcard's name. A reference by name that isn't saved yet, `${name}`, appears as blue text. Option weights such as `3*` and weights at the start of a Text view line are blue too.",
      "Dim gray marks notation that Wakaaka doesn't interpret and passes through: ComfyUI emphasis `(tag:1.2)`, `<lora:…>`, NAI numeric emphasis `1.2::…::` and `BREAK`. It goes into the result as it is.",
      "A red wavy underline is a syntax error that prevents saving (such as an unclosed `{`). A dotted underline is a reference by name that you'll choose when you save.",
      "Dim italic text is a comment (a row starting with `#`). Syntax isn't checked inside comments.",
    ],
    captions: {
      passThrough: "ComfyUI and LoRA notation stays in the result as it is",
    },
  },
};
