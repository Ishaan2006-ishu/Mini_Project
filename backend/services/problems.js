// Versioned, original problems. Only publicProblem crosses the API boundary.
const starters = {
  python: 'import sys\n\ndef solve(data):\n    # Return the result here\n    return ""\n\nprint(solve(sys.stdin.read().strip()))\n',
  javascript: "const data = require('fs').readFileSync(0, 'utf8').trim();\n\nfunction solve(data) {\n  // Return the result here\n  return '';\n}\n\nconsole.log(solve(data));\n",
  java: 'import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n    Scanner input = new Scanner(System.in);\n    // Read input and print your result\n  }\n}\n',
  cpp: '#include <iostream>\n#include <vector>\n#include <string>\nusing namespace std;\n\nint main() {\n  // Read stdin and write to stdout\n  return 0;\n}\n',
}
const problems = [
  ['net-change','Net change','Arrays','easy','Read a single line of space-separated daily changes. Print the total change as an integer.',
    '1–1000 integers, each between −10000 and 10000.', '3 -2 6','7', [['-8 -4','-12'],['0','0'],['9 9 -3','15']]],
  ['first-single','First single','Strings','easy','Read one lowercase word. Print the first character that appears exactly once, or -1 if none exists.',
    '1–10000 lowercase English letters.', 'level','v', [['abba','-1'],['bbac','a'],['z','z']]],
  ['peak-streak','Peak streak','Arrays','medium','Read space-separated daily profits. Print the maximum sum of a nonempty contiguous interval.',
    '1–10000 integers from −1000 to 1000.', '-2 4 -1 3 -6','6', [['-4 -1 -2','-1'],['2 -4 8 1','9'],['3','3']]],
  ['nested-tags','Nested tags','Stacks','medium','Read a sequence of brackets. Print YES when brackets match in nesting order and NO otherwise.',
    '1–10000 characters drawn from ()[]{}.', '{[()]}','YES', [['([)]','NO'],['[]()','YES'],['((','NO']]],
  ['signal-chain','Signal chain','Dynamic programming','hard','Read space-separated signal values. Print the length of the longest strictly increasing subsequence. You may skip values.',
    '1–25000 integers from −1000000 to 1000000. Aim for O(n log n).','3 1 4 2 5','3', [['5 5 5','1'],['-2 0 -1 4 1 2','4'],[Array.from({length:5000},(_,i)=>i).join(' '),'5000']]],
].map(([id,title,topic,difficulty,description,constraints,input,output,hidden]) =>
  ({ id, version:1, title, topic, difficulty, description, constraints, examples:[{input,output}], hidden }))
function publicProblem(p) {
  const { id, title, version, topic, difficulty, description, constraints, examples } = p
  return { id, title, version, topic, difficulty, description, constraints, examples }
}
module.exports = { problems, starters, publicProblem }
