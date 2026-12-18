import { answer } from '../lib/artifacts.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'method_not_allowed'
    });
  }

  const {
    question,
    files = [],
    snips = {},
    layers = {},
    stack = {}
  } = req.body || {};

  if (!question || !String(question).trim()) {
    return res.status(400).json({
      error: 'missing_question'
    });
  }

  try {
    const result = answer(
      question,
      files,
      snips,
      layers,
      stack
    );

    return res.status(200).json({
      answer: result
    });
  } catch (error) {
    console.error('Ask Repo Error:', error);

    return res.status(500).json({
      error: 'ask_failed'
    });
  }
}