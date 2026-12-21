import { handle } from '../server/app.js'

export default { fetch: (request: Request) => handle(request) }
