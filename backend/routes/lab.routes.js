const router = require('express').Router()
const protect = require('../middleware/auth.middleware')
const coding = require('../services/coding')
const full = require('../services/fullMock')
const { Mock } = require('../models/Lab')
const { problems, publicProblem, starters } = require('../services/problems')
const { check, InterviewError } = require('../services/interviewConfig')
const { CreditError } = require('../services/credits')
const { AttemptError } = require('../services/mcq.service')

router.use(protect)
// Owner deferral. Keep attempts and judge services intact but do not dispatch any jobs.
router.use(['/runs','/problems'], (_req,res)=>res.status(404).json({message:'Coding Lab is deferred.'}))
const endpoint = fn => async (req,res) => {
  try {
    if (req.method==='POST') check(req.body && typeof req.body==='object' && !Array.isArray(req.body),400,'Invalid request.')
    res.json(await fn(req))
  } catch(e) {
    if (e instanceof InterviewError || e instanceof CreditError || e instanceof AttemptError) {
      return res.status(e.status).json({message:e.message})
    }
    res.status(e.code===11000?409:503).json({message:'Unable to save this step. Refresh saved progress before retrying.'})
  }
}
function page(req) {
  const index=Number(req.query.page || 0)
  check(Number.isSafeInteger(index)&&index>=0&&index<10000,400,'Invalid page.')
  return index
}
router.get('/problems',endpoint(()=>({problems:problems.map(publicProblem),starters})))
router.get('/runs',endpoint(req=>coding.history(req.user.id,page(req))))
router.post('/runs',endpoint(req=>coding.start(req.user.id,req.body)))
router.get('/runs/:id',endpoint(req=>coding.read(req.user.id,req.params.id)))
router.post('/runs/:id/review',endpoint(req=>coding.review(req.user.id,req.params.id,req.body.approach)))
router.get('/mocks',endpoint(async req=>{
  const rows=await Mock.find({user:req.user.id}).sort({createdAt:-1,_id:-1}).skip(page(req)*10).limit(11).lean()
  return {rows:rows.slice(0,10).map(full.view),more:rows.length>10}
}))
router.post('/mocks',endpoint(req=>full.start(req.user,req.body)))
router.get('/mocks/:id',endpoint(async req=>full.view(await full.expire(req.user.id,req.params.id))))
router.post('/mocks/:id',endpoint(req=>full.action(req.user.id,req.params.id,req.body)))
module.exports=router
