// Remote execution only. Never return provider tokens, raw responses or hidden streams.
const languages = { python: 92, javascript: 93, cpp: 54, java: 91 }
const labels = { 3:'Accepted', 4:'Wrong Answer', 5:'Time Limit Exceeded', 6:'Compilation Error',
  7:'Runtime Error', 8:'Output Limit Exceeded', 9:'Runtime Error', 10:'Runtime Error',
  11:'Runtime Error', 12:'Runtime Error', 14:'Compilation Error' }
function connection() {
  const key = process.env.JUDGE0_RAPIDAPI_KEY
  if (key) return { url:'https://judge0-ce.p.rapidapi.com', headers:{ 'X-RapidAPI-Key':key, 'X-RapidAPI-Host':'judge0-ce.p.rapidapi.com' } }
  if (process.env.JUDGE0_URL) {
    const base = new URL(process.env.JUDGE0_URL)
    if (base.protocol !== 'https:' || base.username || base.password || base.pathname!=='/' || base.search || base.hash ||
        /^(localhost\.?$|127\.|0\.|\[::1\])/.test(base.hostname)) throw Error('Invalid judge configuration')
    return { url:base.origin, headers:process.env.JUDGE0_TOKEN ? { 'X-Auth-Token':process.env.JUDGE0_TOKEN } : {} }
  }
  if (process.env.NODE_ENV === 'development') return {url:'https://ce.judge0.com',headers:{}}
  throw Error('Judge unavailable')
}
async function request(path, body) {
  const {url,headers} = connection()
  const response = await fetch(url+path, { headers:{ ...headers,'Content-Type':'application/json' },
    method:body?'POST':'GET', body:body && JSON.stringify(body), redirect:'error', signal:AbortSignal.timeout(8000) })
  if (!response.ok) throw Error('Judge unavailable')
  const chunks = []
  let bytes = 0
  for await (const chunk of response.body) {
    bytes += chunk.length
    if (bytes > 800000) throw Error('Judge response limit')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
const encode = value => Buffer.from(value).toString('base64')
const decode = value => Buffer.from(value || '', 'base64').toString('utf8')
const normalize = s => s.replaceAll('\r\n','\n').trimEnd()
const metric = n => n != null && Number.isFinite(+n) && +n >= 0 ? +n : null
function verdict(raw, test) {
  const code = raw.status?.id
  if (!Object.hasOwn(labels,code)) throw Error('Judge failed')
  let status = labels[code]
  const output = decode(raw.stdout)
  const diagnostic = decode(raw.compile_output || raw.stderr)
  if (/outofmemoryerror|memoryerror|std::bad_alloc|cannot allocate memory/i.test(diagnostic) && status === 'Runtime Error') status = 'Memory Limit Exceeded'
  if (status === 'Accepted' && test.output !== undefined && normalize(output) !== normalize(test.output)) status = 'Wrong Answer'
  return { status, ...(!test.hidden && { output:output.slice(0,4096), diagnostic:diagnostic.slice(0,3000),
    seconds:metric(raw.time), memoryKB:metric(raw.memory) }) }
}
async function evaluate(source,language,tests,call=request) {
  if (!Object.hasOwn(languages,language) || tests.length < 1 || tests.length > 5) throw Error('Invalid job')
  const submissions = tests.map(t=>({ language_id:languages[language], source_code:encode(source),
    stdin:encode(t.input+'\n'), cpu_time_limit:2, wall_time_limit:6, memory_limit:256000,
    max_file_size:64, max_processes_and_or_threads:48, enable_network:false }))
  const jobs = await call('/submissions/batch?base64_encoded=true',{submissions})
  if (!Array.isArray(jobs) || jobs.length !== tests.length || new Set(jobs.map(j=>j.token)).size !== jobs.length || jobs.some(j=>!/^[-a-zA-Z0-9]{8,80}$/.test(j.token))) throw Error('Job rejected')
  const path = '/submissions/batch?base64_encoded=true&fields=token,status,stdout,stderr,compile_output,time,memory&tokens='+jobs.map(j=>j.token).join(',')
  const deadline = Date.now()+30000
  while (Date.now()<deadline) {
    await new Promise(resolve=>setTimeout(resolve,1000))
    const rows = (await call(path)).submissions
    if (!Array.isArray(rows) || rows.length > jobs.length) throw Error('Unexpected judge response')
    const ordered = jobs.map(j=>rows.find(r=>r?.token===j.token))
    if (ordered.some(r=>!r || [1,2].includes(r.status?.id))) continue
    const results = ordered.map((r,i)=>verdict(r,tests[i]))
    const passed = results.filter(r=>r.status==='Accepted').length
    const hidden = results.filter((_,i)=>tests[i].hidden)
    return {status:results.find(r=>r.status!=='Accepted')?.status || 'Accepted', passed,total:tests.length,
      visible:results.filter((_,i)=>!tests[i].hidden),hiddenPassed:hidden.filter(r=>r.status==='Accepted').length,hiddenTotal:hidden.length}
  }
  throw Error('Judge timeout')
}
module.exports = { evaluate, languages, verdict }
