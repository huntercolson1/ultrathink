---
title: Why AI Hallucinations Happen
date: 2026-05-01
author: Hunter Colson
published: true
subtitle: Why a convincing answer can be wrong, and what it takes to check it.
description: How language-model training, incomplete knowledge, and the pressure to answer lead to hallucinations, even when a response includes sources.
tags:
  - ai
  - llm
  - reliability
  - research
---

A chatbot gives you a journal reference to support an explanation. The title fits your question, the authors sound plausible, and the citation looks complete. When you try to find the paper, though, the details don't match. Perhaps the author is real but wrote a different paper; perhaps the entire reference was invented.

This is an **AI hallucination**: a generated claim that is false or unsupported by the material the system was supposed to use. A hallucination can appear in the middle of an otherwise accurate answer, expressed with exactly the same confidence as the sentences around it. The difficulty is recognizing where a good explanation has crossed into an unsupported claim.

The model has learned what a reference looks like, yet it may not reliably know which title, authors, and publication details belong together. Understanding how it produces that reference helps explain both why these errors happen and why familiar fixes, such as asking for sources, only go so far.

## Learning to produce an answer

During its initial training, called **pretraining**, a language model repeatedly predicts the next piece of text. These pieces are **tokens**, which can be words, word fragments, or punctuation. The model assigns probabilities to possible next tokens, compares its predictions with the text in the training example, and adjusts its internal numerical settings, or **parameters**, to make the observed continuation more likely.

Across many examples, this process teaches it factual associations as well as grammar and patterns of explanation. Seeing “Paris” in discussions of France's capital helps it learn that relationship. Learning how words and ideas relate also lets it [compose sentences it never encountered verbatim](https://www.jmlr.org/papers/v3/bengio03a.html).

To generate an answer, the model selects a token, adds it to the text, and continues predicting. Each selection becomes part of the context for the next one. If it begins a reference with an invented title, the rest of the citation can develop around that mistake: authors, a journal, and even a summary that sound appropriate for the supposed paper.

When the model answers from its training alone, those details are being generated from learned patterns. There usually isn't a database record behind each sentence that you can open to recover its source. Some facts may be represented accurately and recalled consistently, while others are incomplete or confused with similar material. The wording doesn't reliably reveal the difference.

## Familiar wording can outlast reliable knowledge

Human writing contains true statements alongside errors, fiction, outdated information, and repeated misconceptions. Predicting that writing does not automatically establish which claims are true. A false answer that appears often can become an easy continuation to generate. The probability assigned to a token describes how likely that continuation is in context; it does not directly measure whether the completed claim is true.

[TruthfulQA](https://aclanthology.org/2022.acl-long.229/) tests this by asking questions that make common misconceptions tempting answers. In the original 2022 study, the models often reproduced those misconceptions, and larger models were not consistently more truthful. This was a finding about the models and questions tested at the time, but it demonstrates how learning familiar answers can work against factual accuracy.

Knowledge also depends on how much relevant information was available to learn. [Kandpal and colleagues](https://proceedings.mlr.press/v202/kandpal23a.html) counted pretraining documents that mentioned the entities involved in a question and its answer. Their models performed worse when fewer such documents were available. A model can therefore explain the recurring ideas in a research field while struggling with the details of one obscure paper.

Even a well-learned fact can become outdated. An officeholder changes, a software feature disappears, or a policy is revised. Supplying today's date tells the model when the conversation is happening; it doesn't supply the new officeholder, documentation, or policy. To answer correctly, the system needs access to the changed information and must use it appropriately.

## Why the model answers anyway

A deployed chatbot goes through training beyond pretraining. Examples and feedback shape how it follows instructions, responds to requests, and handles uncertainty. That can teach useful behavior, including asking a clarifying question or declining to make an unsupported claim. Whether a system uses those options depends partly on how its answers are rewarded and evaluated.

Imagine a test that awards one point for a correct answer and zero for both a wrong answer and “I don't know.” Guessing offers a chance of earning the point; admitting uncertainty never does. If developers choose models using that score, they can favor a model that answers more questions incorrectly over one that leaves its knowledge gaps visible. [OpenAI's analysis of hallucinations](https://openai.com/index/why-language-models-hallucinate/) describes this incentive and argues for evaluations that treat an appropriate admission of uncertainty differently from a mistake.

There is a further difficulty: the system has to recognize when its information is insufficient. Knowing how to write “I don't know” doesn't ensure that it will say so at the right time. A request can even hide a false premise. For example, “What year did this company win the award?” invites a date even if the company never won it. The system needs to check the premise before supplying a year.

The appropriate next step depends on the gap. An ambiguous question may need clarification, while an obscure fact may need a search. When neither provides enough support, the answer should explain what remains unresolved. A general instruction to “be accurate” does not supply the missing evidence or guarantee that the model will recognize the gap.

## What changes when an answer has sources

A system can search for documents and give the results to the model before it writes. This is **retrieval-augmented generation**, or **RAG**. The retrieved material might be a webpage, an internal policy, or a database record. It supplies information the model may not have learned and gives the reader something to check.

Retrieval introduces its own failure points. Search can return an outdated document or a page about a similarly named product. Even with the right passage in front of it, the model can misread a condition, combine separate statements incorrectly, or add a detail that the passage never supplied.

Suppose a policy allows reimbursement for travel approved in advance. An answer that says “Travel is reimbursable” drops the condition that determines eligibility. The link may lead to the correct policy, but the reader still receives incomplete advice. Checking that a citation exists would miss this error; comparing the sentence with the relevant passage would catch it.

This distinction is often described as **factuality** versus **faithfulness**. Factuality asks whether a claim is true in the world. Faithfulness asks whether it accurately represents the source. If a report describes a treatment but gives no outcome, a summary that adds “the patient improved” is unsupported even if the patient really did improve. Conversely, a summary can faithfully repeat a source that is wrong. [Maynez and colleagues](https://aclanthology.org/2020.acl-main.173/) examined these problems in generated summaries.

The [RAGTruth study](https://aclanthology.org/2024.acl-long.585/) documents unsupported claims and contradictions in answers generated with retrieved material. Access to evidence helps, but the answer still has to preserve what that evidence actually says. For a research citation, this means checking the result, population, and limitations associated with the claim, as well as the reference's title and authors.

## Can the system detect its own mistakes?

One useful signal is disagreement between answers to the same question. If repeated responses give different dates for an event, at least some must be wrong. **Semantic entropy** measures this uncertainty at the level of meaning: “1998” and “It happened in 1998” agree, whereas “1998” and “2003” do not.

[Farquhar and colleagues](https://www.nature.com/articles/s41586-024-07421-0) used semantic entropy to detect errors that vary across generated answers. Their method produces multiple answers and groups them by meaning before measuring the disagreement. A system can use this signal to flag an answer for checking or decide that it should seek more information.

The method has an important limit. A model that has learned a misconception may repeat it consistently, producing agreement without accuracy. Making an answer more repeatable does not establish that it is true, and asking the same model to approve its previous answer may leave the underlying mistake untouched. Rechecking is more informative when it brings in something independent, such as an original document or a calculation.

## Reading claims about hallucination rates

A reported hallucination rate is only meaningful alongside its test. A short factual answer may contain one checkable claim; a research summary may contain dozens. Counting an entire response as wrong because of one error gives a different result from counting the incorrect claims within it.

[FActScore](https://aclanthology.org/2023.emnlp-main.741/) addresses this problem by breaking long answers into individual factual claims and checking their support. A paragraph can then be assessed as partly supported, instead of receiving a single all-or-nothing verdict. A test of short factual answers measures something different from a test of whether a summary preserves the source it was given.

Comparisons also need to identify the model version, its access to sources, and how unanswered questions were counted. [SimpleQA](https://openai.com/index/introducing-simpleqa/) separates correct answers, incorrect answers, and questions the model did not attempt. That distinction matters when one system's lower error rate comes from declining more questions. Without the task and scoring rules, a percentage alone tells you little about the answers you will actually receive.

## Checking an answer you plan to use

Start with the claims your work depends on. If you're using a calculation, reproduce it with a calculator or code. If you're relying on a recent fact, look for a dated source that covers it. For a summary, compare the output with the original document, especially where it adds causes, outcomes, quantities, or exceptions.

For the journal reference at the beginning of this article, there are two checks. First, find the work independently and confirm that its title, authors, and publication details match. Then read the passage that is supposed to support the answer. A genuine paper can still be cited for a finding it never reported, or for a broader conclusion than its evidence allows.

Long answers become easier to assess when you separate their claims. A paragraph might correctly describe who was studied and what was measured, then overstate the result. You can retain the supported information while correcting that conclusion. Asking the assistant to identify supporting passages can make this comparison easier, provided you open the source and check those passages yourself.

When the source leaves a question unanswered, preserve that gap in the final text. A report that doesn't describe an outcome can be summarized without inventing one. An answer that makes its limits visible gives you a clearer basis for deciding what to use and what still needs investigation.
