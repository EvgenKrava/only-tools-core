#!/usr/bin/env node
// Puts the first posts into the posts table: AWS_PROFILE=yevhenii AWS_REGION=us-east-1 node apps/api/seed/seed.mjs onlytools-posts
// Safe to run again: a post that is already there is never changed.
import { DynamoDBClient, PutItemCommand } from '@aws-sdk/client-dynamodb'
import { seedPosts } from './parse.mjs'

const table = process.argv[2]
if (!table) throw new Error('usage: seed.mjs <table>')
const ddb = new DynamoDBClient({})
for (const p of seedPosts()) {
  const Item = {
    pk: { S: p.slug }, date: { S: p.date }, status: { S: p.status }, app: { S: p.app },
    updatedAt: { S: `${p.date}T12:00:00.000Z` }, texts: { S: JSON.stringify(p.texts) },
  }
  try {
    await ddb.send(new PutItemCommand({ TableName: table, Item, ConditionExpression: 'attribute_not_exists(pk)' }))
    console.log(`added ${p.slug} (${Object.keys(p.texts).join(', ')})`)
  } catch (e) {
    if (e.name !== 'ConditionalCheckFailedException') throw e
    console.log(`kept ${p.slug}, it is already there`)
  }
}
