---
title: What it costs to host a small app | Only Tools
description: My whole AWS bill for November was $3.11. Why it is so low, what I removed and what makes it grow.
app: gig
kind: post
date: 2026-12-23
---
# What it costs to host a small app

In November 2026 my whole AWS bill was $3.11, tax included. That covers the onlytools.click site, the shared sign-in and several apps, plus $0.36 for another project of mine. There are not many users yet, and this is exactly the stage this setup is for.

## Why it is so low

An ordinary server runs around the clock, and you pay for it even when nobody visits at night. I have no server that is always on. Code runs when someone opens a page or presses a button, and the database charges per request too. With no visitors, there is almost nothing to pay for.

## What I removed

Small fixed fees are easy to miss one by one, but they come every month:

- a separate encryption key in AWS KMS costs $1 a month, and I had several;
- each secret in Secrets Manager costs $0.40 a month.

I moved the keys and secrets to Parameter Store, where standard parameters are free. The data is still encrypted.

## What makes the bill grow

- **AI.** Reading photos and text is paid per request.
- **SMS.** Every message costs money, so it is better to start with email.
- **Photos and video.** You pay for storage and for views.
- **Many users.** Paying per request is good at the start. Under a large steady load an ordinary server can be cheaper, and then it is worth doing the math again.

## Why I quote more for a pilot

For a [business pilot](/pilot) I plan about $20 a month. It has its own data, backups and room for a few hundred of your customers, and I would rather quote a sum with a margin than raise it later.

**[See the pilot](/pilot)**
