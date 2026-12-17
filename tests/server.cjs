const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const types = {html:'text/html; charset=utf-8',js:'text/javascript',mp3:'audio/mpeg',gz:'application/gzip',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'}
function server(port=0) {
  const app = http.createServer((req,res) => {
    const file = req.url.split('?')[0].replace(/^\/$/,'/index.html')
    // The Kyrgyz dictionary is data the page loads like balance.json.
    const type = file==='/game/balance.json' || /^\/i18n\/ky[\w-]*\.json$/.test(file) ? 'application/json' :
      file.endsWith('.mjs') && file.startsWith('/game/') ? types.js : types[file.split('.').pop()]
    if (!/^\/([\w-]+\/)*[\w-]+[\w.-]*$/.test(file) || !type || file.startsWith('/tests/')) {
      res.writeHead(404).end()
      return
    }
    const src = path.join(__dirname,'..',file)
    fs.stat(src,(err,stat)=>{
      if (err || !stat.isFile()) return res.writeHead(404).end()
      res.writeHead(200,{'Content-Type':type,'Content-Length':stat.size,'Cache-Control':'no-cache'})
      fs.createReadStream(src).on('error',()=>res.destroy()).pipe(res)
    })
  })
  return new Promise(resolve=>app.listen(port,'127.0.0.1',()=>resolve(app)))
}
module.exports = server
if (require.main === module) server(8765).then(()=>{
  console.log('http://127.0.0.1:8765/')
  if(process.platform==='win32' && process.argv.includes('--open'))
    require('node:child_process').execFile('explorer.exe',['http://127.0.0.1:8765/'])
})
