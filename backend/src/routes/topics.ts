import { Router } from 'express'
import { getRelatedPosts } from '../services/relatedPostsService.js'

export const topicsRouter = Router()

topicsRouter.get('/topics/related-posts', async (request, response, next) => {
  try {
    response.json(await getRelatedPosts(request.query.query, request.query.limit))
  } catch (error) {
    next(error)
  }
})
