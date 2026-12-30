const { randomInt } = require('node:crypto');
const { digest } = require('./pricing');
const library = require('./practiceLibrary.json');

const topics = {};
const bank = {};
const levels = ['easy', 'medium', 'hard'];

// Each pair shares a choice set. The first two choices correspond to the two prompts.
// Shuffle independently before delivery. Only the server constructs the answer key.
function add(category, topic, ...pairs) {
  topics[topic] = category;
  bank[topic] = {};
  pairs.forEach((line, i) => {
    const [choices, q1, why1, q2, why2] = line.split('|');
    bank[topic][levels[i]] = [q1, q2].map((questionText, index) => ({
      questionText, choices: choices.split(' / '), index, explanation: index ? why2 : why1,
    }));
  });
}

add('Technical', 'DSA',
  'Stack / Queue / Set / Tree|Which structure removes the most recently pushed item first?|A stack is last in, first out.|Which structure serves arrivals in order?|A FIFO queue removes the oldest item first.',
  'O(log n) / O(n) / O(1) / O(n squared)|Worst-case search time in a sorted array using binary search?|Each probe halves the remaining range.|Worst-case search time in an unsorted singly linked list?|Every node may need inspection.',
  'BFS / Dijkstra / DFS / Prim|Which traversal uses a FIFO frontier for shortest paths in an unweighted graph?|Breadth-first layers visit vertices by distance.|Which algorithm finalizes minimum tentative distances for nonnegative weighted paths?|Dijkstra selects the cheapest unsettled vertex and relaxes its edges.');
add('Technical', 'DBMS',
  'SELECT / INSERT / DROP / UPDATE|Which SQL statement reads rows?|SELECT returns a query result.|Which SQL statement adds new rows to a table?|INSERT writes new rows.',
  'WHERE / HAVING / ORDER BY / LIMIT|Which clause filters individual rows before grouping?|WHERE limits input rows.|Which clause filters groups based on COUNT(*)?|HAVING applies after aggregation.',
  'Dirty read / Phantom read / Deadlock / Lost update|Which anomaly exposes data that is later rolled back?|A dirty read sees uncommitted writes.|A repeated range query sees newly inserted qualifying rows. Which anomaly occurred?|Phantoms change the membership of a result set.');
add('Technical', 'OS',
  'Scheduler / File system / Compiler / Linker|What selects the next runnable task?|The scheduler allocates CPU time.|What organizes named files in directories?|The file system maps paths to stored files.',
  'Context switch / Page fault / Polling / Spooling|What saves one task state and restores another on a CPU?|A context switch changes the executing task.|What exception occurs on access to a valid virtual page absent from memory?|A page fault lets the OS load the missing page.',
  'Deadlock / Starvation / Thrashing / Preemption|Two tasks each hold the only resource the other needs forever. What is this?|The circular wait prevents progress.|A ready low-priority task waits indefinitely while others progress. What is this?|Starvation denies service despite system progress.');
add('Technical', 'CN',
  'DNS / DHCP / SMTP / FTP|Which protocol resolves domain names?|DNS maps names to records including IP addresses.|Which protocol leases IPv4 configuration to clients?|DHCP supplies network configuration for a lease period.',
  'TCP / UDP / ARP / ICMP|Which transport provides a reliable ordered byte stream?|TCP sequences and retransmits bytes.|Which transport sends datagrams without built-in retransmission?|UDP provides datagrams without delivery guarantees.',
  'Flow control / Congestion control / Fragmentation / Routing|Which TCP mechanism protects a slow receiver via its advertised window?|The receiver window bounds outstanding data.|Which TCP mechanism adjusts sending pressure in response to network loss?|The congestion window responds to network conditions.');
add('Technical', 'OOP',
  'Class / Object / Loop / Package|What defines an instance blueprint in class-based OOP?|A class declares state and behavior.|What is a concrete instance of a class?|An object carries instance state.',
  'Encapsulation / Inheritance / Recursion / Iteration|Which principle protects state behind controlled methods?|Encapsulation controls access to internal state.|Which mechanism derives a subclass from a base class?|Inheritance shares base behavior with derived types.',
  'Composition / Runtime polymorphism / Overloading / Global state|A service holds a replaceable strategy object. Which structural relationship is this?|Composition assembles collaborators through a has-a relationship.|Which mechanism selects an overridden implementation from the receiver type at runtime?|Dynamic dispatch implements runtime polymorphism.');
add('Technical', 'Web development',
  'HTML / CSS / SQL / DNS|Which language describes page structure?|HTML defines markup and semantic elements.|Which language controls page presentation?|CSS defines style rules.',
  'Grid / Flexbox / Float / Inline text|Which CSS layout uses explicit row and column tracks?|Grid models two dimensions.|Which CSS layout distributes items along a main axis with a cross axis?|Flexbox is organized around one primary axis.',
  'Event capture / Event bubbling / Reflow / Hydration|Which event phase travels from ancestors toward the target?|Capture visits ancestors on the way down.|Which phase of a bubbling event visits parents after the target?|Bubbling propagates up the ancestor chain.');
add('Technical', 'APIs',
  'GET / DELETE / PATCH / CONNECT|Which HTTP method retrieves a representation without requesting a change?|GET requests a resource representation.|Which method requests removal of a resource mapping?|DELETE removes the association with the target URI.',
  '201 / 204 / 404 / 500|Which HTTP success code explicitly indicates resource creation?|201 means Created.|Which success status explicitly indicates no response content?|204 means No Content.',
  'Idempotency key / If-Match / Content-Type / Accept|Which client token can identify repeated POST attempts as one operation?|The server can replay the stored result for that operation key.|Which HTTP precondition prevents overwriting a changed version using its entity tag?|If-Match requires the current representation to match the supplied tag.');
add('Technical', 'Git',
  'git status / git log / git init / git clone|Which command summarizes staged and unstaged changes?|Status compares the index, working tree and current commit.|Which command lists reachable commit history?|Log follows commit ancestry.',
  'git fetch / git merge / git diff / git tag|Which command normally refreshes remote tracking refs without integrating them?|Fetch downloads objects and updates tracking refs.|Which command integrates another branch into the current branch using their histories?|Merge joins the histories or fast-forwards.',
  'git revert / git cherry-pick / git stash / git show|Which operation records the inverse of a selected commit as a new commit?|Revert preserves existing shared history.|Which operation applies the change from a selected commit onto another branch?|Cherry-pick replays that change on the current branch.');
add('Technical', 'System design',
  'Cache / Load balancer / Compiler / Logger|What stores reusable results close to consumers?|Caches avoid repeating expensive work.|What distributes incoming requests across servers?|A load balancer chooses a backend.',
  'Replication / Sharding / Compression / Batching|Which strategy keeps copies of the same data on multiple nodes?|Replication duplicates records across nodes.|Which strategy assigns disjoint key ranges to different storage nodes?|Sharding partitions data by key.',
  'Backpressure / Circuit breaker / Fan-out / Polling|Which mechanism asks producers to slow down when consumers fall behind?|Backpressure limits incoming work based on capacity.|Which pattern temporarily stops calls to a consistently failing dependency?|A circuit breaker opens after failures to allow recovery.');

add('Programming', 'Java',
  'boolean / int / double / char|Which primitive stores true or false?|A boolean represents two logical values.|Which Java primitive is a signed 32-bit integer?|An int has 32 bits.',
  'HashSet / ArrayList / TreeMap / PriorityQueue|Which collection stores distinct elements using hashing?|HashSet checks equality within hash buckets.|Which resizable array supports duplicate elements and indexed access?|ArrayList stores an ordered sequence.',
  'volatile / synchronized / transient / static|Which field modifier provides visibility of writes without making increments atomic?|Volatile reads observe writes but increment combines multiple operations.|Which method modifier acquires a monitor on entry?|Synchronized methods use the instance or class monitor.');
add('Programming', 'Python',
  'list / tuple / set / dict|Which built-in mutable sequence uses square brackets for its literal?|Lists can be changed in place.|Which immutable sequence can hold mixed values separated by commas?|Tuples fix the sequence of references.',
  'range / enumerate / len / sorted|Which built-in represents an arithmetic progression without storing every term?|Range computes values from start, stop and step.|Which built-in pairs successive indices with iterable elements?|Enumerate yields counter and value pairs.',
  'Shallow copy / Deep copy / Assignment alias / Iterator|Which operation creates a new outer list sharing its nested lists?|A shallow copy retains nested references.|Which copy recursively duplicates ordinary nested lists of numbers?|Deep copying follows nested mutable containers.');
add('Programming', 'C++',
  'bool / char / void / float|Which fundamental type represents truth values?|Bool holds true and false.|Which type is used for an ordinary single character literal in C++?|An ordinary single character literal has type char.',
  'std::vector / std::map / std::list / std::queue|Which container provides a growable contiguous sequence of integers?|A vector stores ordinary elements contiguously.|Which sorted associative container maps unique keys to values?|A map orders key-value pairs by key.',
  'std::unique_ptr / std::shared_ptr / std::weak_ptr / Raw observer pointer|Which smart pointer transfers exclusive ownership by moving?|A unique pointer cannot be copied.|Which smart pointer tracks multiple owning references and destroys the object after the last owner releases it?|Shared pointers maintain an ownership count.');
add('Programming', 'JavaScript',
  'const / let / return / await|Which declaration creates a block-scoped binding that cannot be reassigned?|Const protects the binding, not object contents.|Which declaration creates a reassignable block-scoped variable?|Let permits reassignment within its scope.',
  'map / filter / reduce / find|Which array method transforms each present item into a corresponding new array entry?|Map preserves index correspondence.|Which method retains all items for which a predicate succeeds?|Filter keeps the matching subset.',
  'Microtask / Timer task / Synchronous call / Animation frame callback|How is a resolved Promise reaction scheduled in a browser?|Promise reactions run at a microtask checkpoint.|What kind of work does setTimeout schedule for a later event loop turn?|A timer queues a task after its delay.');
add('Aptitude', 'Quantitative aptitude',
  '20 / 25 / 40 / 50|What is 10% of 200?|Divide 200 by ten.|What is one quarter of 100?|Divide 100 by four.',
  '120 / 125 / 130 / 150|An item costs 100 before a 20% increase. What is the new cost?|Multiply 100 by 1.2.|After a 20% discount the price is 100. What was the original price?|Divide 100 by 0.8.',
  '6 / 8 / 10 / 12|Two workers take 10 and 15 hours separately. How many hours together at constant rates?|Their rates add to 1/6 job per hour.|Two pumps fill a tank in 12 and 24 hours separately. How many hours together?|Their combined rate is 3/24 tank per hour.');
add('Aptitude', 'Logical reasoning',
  '16 / 13 / 14 / 15|Double each term starting with 2, 4, 8. What comes next?|Twice eight is sixteen.|Add three each time starting with 4, 7, 10. What comes next?|Ten plus three is thirteen.',
  'A / B / C / D|A precedes B, B precedes C and C precedes D. Who is first?|Transitivity puts A before all others.|D is first, A is last and C immediately follows B in a line of four. Who is second?|B and C must occupy the two middle slots.',
  'Must be true / Must be false / Undetermined / Contradictory premises|All red tiles are square. Some tiles are red. Some tiles are square. How certain is the conclusion?|The red tiles witness the existence of squares.|No square is blue. All red tiles are square. Some red tiles are blue. How certain is the conclusion?|Every red tile is excluded from being blue.');
add('Aptitude', 'Verbal aptitude',
  'Brief / Abundant / Silent / Costly|Which word means concise?|Brief describes short expression.|Which word means plentiful?|Abundant means available in large quantities.',
  'Contrast / Cause / Addition / Sequence|What relation does however usually signal between clauses?|However introduces an opposing point.|What does because introduce in a sentence?|Because gives a reason.',
  'Entailed / Contradicted / Unrelated / Ambiguous timing|Only members entered and Ali entered. How does the claim that Ali is a member relate to the premises?|Membership is required for entry.|All attendees registered and Bea attended. How does the claim that Bea did not register relate to the premises?|Attendance implies registration so the claim conflicts.');
add('HR', 'HR',
  'Situation / Task / Action / Result|Which STAR component sets the context?|Situation describes the background.|Which STAR component explains your responsibility?|Task identifies what you needed to accomplish.',
  'Specific action / Measured result / Job title / Team size|Which type of evidence is the statement I introduced peer review?|It specifies an intervention you made.|Which type of evidence is the statement defects fell from eight to three?|It quantifies the change in outcomes.',
  'Cite a measured change and acknowledge other factors / Separate your work from team contributions / Invent a target / Claim sole credit|How can you discuss impact without asserting unsupported causality?|State the observation and its limitations.|How can you clarify ownership when describing a shared project?|Distinguishing individual actions makes the example verifiable.');
add('English', 'English',
  'is / are / am / be|Complete the sentence in the simple present. The report ___ ready.|A singular third-person subject takes is.|Complete the sentence in the simple present. The files ___ ready.|A plural subject takes are.',
  'has / have / having / had|Use the present perfect. Each applicant ___ submitted a form.|Each takes a singular verb.|Use the present perfect. Both applicants ___ submitted a form.|Both refers to a plural subject.',
  'had tested / would have tested / will test / tests|Complete a past counterfactual. If we ___ the fix, we would have found the bug.|The conditional clause takes the past perfect.|Complete a past counterfactual. We ___ the fix if we had had time.|The result clause takes would have plus the past participle.');

// Each group of four related prompts supplies plausible alternatives for its peers.
// IDs depend only on the prompt and its scope, never on the correct choice.
for (const topic of Object.keys(topics)) {
  for (const level of levels) {
    const pool = bank[topic][level];
    const { chapter, items } = library[topic][level];
    items.forEach(([answer, questionText, explanation], i) => {
      const offset = i - i % 4;
      const choices = items.slice(offset, offset + 4).map(item => item[0]);
      pool.push({ questionText, explanation, choices, index: choices.indexOf(answer), chapter });
    });
    for (const item of pool) {
      item.chapter ||= 'Core concepts';
      item.id = digest([topic, level, item.questionText]).slice(0, 20);
    }
  }
}

function sample(topic, difficulty, count, selection) {
  const pool = bank[topic][difficulty].filter(q => !selection || selection.includes(q.id));
  return Array.from({ length: count }, () => {
    const [item] = pool.splice(randomInt(pool.length), 1);
    const order = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = randomInt(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    return { questionText: item.questionText, explanation: item.explanation,
      options: order.map((n, i) => 'ABCD'[i] + '. ' + item.choices[n]),
      correctAnswer: 'ABCD'[order.indexOf(item.index)] };
  });
}

module.exports = { topics, bank, levels, sample };
