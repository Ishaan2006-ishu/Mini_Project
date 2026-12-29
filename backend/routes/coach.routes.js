const router=require('express').Router()
const protect=require('../middleware/auth.middleware')
const coach=require('../services/coach')
const {check,InterviewError}=require('../services/interviewConfig')

const endpoint=fn=>[protect,async (req,res)=>{
  try {
    if(req.method==='POST')check(req.body && typeof req.body==='object' && !Array.isArray(req.body),400,'Invalid request.')
    res.json(await fn(req))
  } catch(error) {
    if(error instanceof InterviewError)return res.status(error.status).json({message:error.message})
    if(error.code===11000)return res.status(409).json({message:'Another plan request is in progress. Reload shortly.'})
    res.status(503).json({message:'Coach unavailable. Reload your saved plan before retrying.'})
  }
}]
router.get('/plans/preparation',...endpoint(req=>coach.dashboard(req.user)))
router.post('/plans/preparation',...endpoint(req=>coach.generate(req.user,req.body)))
router.post('/plans/:id/decision',...endpoint(req=>coach.act(req.user.id,req.params.id,req.body)))
for(const action of ['complete','reschedule']){
  router.post('/plans/:id/tasks/:taskId/'+action,...endpoint(req=>
    coach.act(req.user.id,req.params.id,{...req.body,action},req.params.taskId)))
}
// An attachment is previewed as plain text. Only the subsequent JSON turn saves a message.
const files=require('../services/resume/files')
const {readDocument}=require('../middleware/documentUpload')
router.post('/coach/chat',(req,res,next)=>req.is('application/json') || !req.get('content-type') ? next('route') : next(),
  protect,...readDocument(async (req,name)=>{
    const {text}=await files.ingest(req.body,name,req.get('content-type'))
    files.check(text.trim(),422,'No readable text found. Paste the text instead.')
    return {text:require('../services/resume/content').redact(text)}
  }))
router.post('/coach/chat',...endpoint(req=>coach.chat(req.user,req.body)))
module.exports=router
