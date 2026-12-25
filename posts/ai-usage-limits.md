---
title: More than counting tokens
slug: more-than-counting-tokens
feedId: https://tyler.dev/writing/ai-usage-limits/
description: "Learning system design through everyone's favorite AI feature: usage limits."
status: published
date: 2026-12-24
series: Designing a system for AI usage limits
part: 1
---
I've been thinking a lot lately about what skills matter as AI changes software development. I'm sure I'm not alone in feeling a bit of existential dread. While scrolling through X The Everything App late one night, as one does, I came across [this thread](https://x.com/kirtandopamine/status/2135633252534964725) about an OpenAI interview.

The author shared the system design task they were given: design a system for five-hour and weekly usage limits with 99.95% accuracy and a reset button. Oh, and assume Tibo is one of your users during the holidays.

Usage limits. Huh. It had never occurred to me that something as seemingly small as usage limits could be a system design problem. Of course, it very obviously is. But as users, we simply see number go down and rage against the provider.

This was the first time distributed systems really became interesting to me. It also gave me some direction in figuring out what skills to develop in this uncertain age of AI. I decided I'd learn by designing a hypothetical usage-limit system from scratch, and figured this was the perfect way to start a blog. So that's what we'll be doing over the course of this series.

### What is usage anyway?

One thing I've learned over the years from technical interviews is to ask clarifying questions. So before we can design a system for usage
limits, we need to first ask what usage even is.

What are conversations fundamentally? Input and output. When sending a message to a model, you are providing input. When the model responds, it's providing output. Both consist of chunks of text, or tokens.

Okay, so we have input tokens and output tokens. We've reached our definition of usage, right? Not quite. Input and output tokens are not created equal. ~~Talk~~ Input is cheap. Well, relatively speaking. The LLM still has to process our input, but it has the luxury of processing those tokens in parallel. Output tokens, on the other hand, have to be generated one at a time. So it wouldn't make much sense to weigh input and output equally when calculating usage.

How should we calculate usage then? We can convert tokens to weighted units. Let's say that generating an output token costs four times as much as processing an input token. For simplicity, we'll assume none of our input tokens are cached. So now we have:

- 1 input token = 1 unit
- 1 output token = 4 units

A request using 20 input tokens and 10 output tokens would equal 60 units. We now have our definition of usage.

### When should we reject a request?

Let's assume Product came down and told us we must not allow users to exceed their quota. No exceptions. Only the Sith deal in absolutes, but okay fine. For now, let's work with a single quota and assume we're processing one request at a time.

So then if a user has 100 units of usage remaining, what should we do with a request containing 80 input units? This only leaves a budget of 20 output units, or 5 output tokens, and we don't know what the final output length is in advance.

Now, some readers might say "Just let the request complete, what's a little extra usage? Tibo, pls". But remember our assumed product decision: we _must not_ allow users to exceed their quota. Thanks, Tibo.

Okay, well we still have 5 output tokens. Could we generate a limited response that those tokens could fit in? Maybe, but it likely wouldn't be very useful beyond a response of "get rekt, kid". But maybe we could define a minimum number of output tokens to give the model a reasonable chance of producing a useful response.

So then let's establish our rule for rejecting requests: a request must have enough quota remaining to cover both its input and some minimum number of output tokens. If it doesn't, we reject it. Otherwise, we'll limit how many tokens the model can generate based on the remaining quota after input.

I found this design decision particularly interesting to reason about. A seemingly straightforward engineering problem turned out to be just as much a product problem. Simply having a usage cap doesn't tell us whether to reject a request, truncate its response, or allow a little overshoot.

### When should usage be charged?

Okay, so we've allowed a request to go through. At what point do we actually deduct usage? Let's say the model generates a response, but our connection drops before we receive it. Have we used anything?

From the user's perspective, it may seem reasonable not to deduct usage. They never got a response, after all. But the server still spent compute generating output. If we only charge for the responses the user receives, they could eventually consume far more compute than their quota allows. And we know how Product feels about that.

Alright, so our decision will be to deduct usage once the model finishes generating a response, regardless of whether the user receives it. "That's not fair!" you might furiously tweet (don't @ me). But I don't make the rules, sorry. We can only hope a benevolent head of Product presses the reset button for our troubles.

Of course, that leaves us with a few more questions. What if the model fails partway through generating output? Given our strict limit policy, do we charge for partial computation? How would we measure it? What happens if the user retries? I haven't answered these questions myself yet, but we'll get to this in a future post that's focused on failure and recovery.

### What if we can't verify usage?

So far, we've been assuming that we know how much quota a user has remaining. But what if we don't?

Let's start with a pretty simple architecture:

```mermaid
flowchart LR
    A[Client] <--> B[API Server]
    B <--> C[(Data Store)]
```

Our data store is the source of truth for usage, so the API server needs to consult it before allowing a request. But let's say the API server can't reach the data store. The client still shows that the user has 100% of their quota remaining. Should we just take the client's word for it and let the request go through?

Let's say you're using multiple devices, a desktop and phone. You have 100 units of usage remaining. You used 60 units on your phone, but your desktop hasn't updated your balance yet. Now the data store becomes unreachable, and you submit a request from your desktop that would consume another 60 units. If the server takes the desktop's word for it, we've just allowed the user to consume 120 units when they only had 100 available. Product is furious!

Of course, we also have to consider users being little tricksters. What if they are able to modify a request to make it look like they have more quota remaining than they actually do? Hacking is illegal and for nerds, but that's not much of a security policy.

It may seem obvious that we shouldn't trust the client over our own data store, but I thought it was worth exploring why. Given our strict usage policy, we'll reject the request in this scenario. But we don't actually know whether the user has exhausted their quota, so rather than tell them they've hit their limit, we'll let them know the service is unavailable and ask them to try again later. Let's join hands in shouting for another reset once service resumes.

### Is that it?

Alright, so we've established some rules for our usage limit system. We know what counts as usage, when to reject a request, when to charge for it, and what to do when we can't verify the balance. We've defined how we want our system to behave, but we haven't figured out how to guarantee that behavior yet.

Working through these design problems was pretty fun for me. So far, the process hasn't felt much different from designing any other feature I'd typically work on, but I've really only scratched the surface.

In the next post, we'll look at how to enforce our usage limits when multiple requests are being processed at once. This is where I'll really start building some new muscles, so I have some studying to do.

Writing is pretty new for me as well. I thought I'd enjoy this part the least, but it turned out to be pretty stimulating. Hopefully this was coherent and you enjoyed your stay. Let me know what you think (@ me, you won't).
