import {
  type GraphAnswer,
  type GraphSpec,
  type PublicGraph,
  toPublicGraph,
} from "./graph/model";

export type ShortQuestion = {
  id: string;
  kind: "short";
  section: "comprehension" | "analysis";
  prompt: string;
  modelAnswer: string;
  rubric: string[];
  points: number;
};

export type McqQuestion = {
  id: string;
  kind: "mcq";
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  /** Optional short explanation for each option, in choice order. */
  choiceExplanations?: string[];
  points: number;
};

export type GraphQuestion = {
  id: string;
  kind: "graph";
  prompt: string;
  points: number;
  spec: GraphSpec;
};

export type StoredQuestion = ShortQuestion | McqQuestion | GraphQuestion;

export type PublicQuestion =
  | {
      id: string;
      kind: "short";
      section: "comprehension" | "analysis";
      prompt: string;
      points: number;
    }
  | {
      id: string;
      kind: "mcq";
      prompt: string;
      choices: string[];
      points: number;
    }
  | {
      id: string;
      kind: "graph";
      prompt: string;
      points: number;
      graph: PublicGraph;
    };

export type AnswerSet = {
  shorts: Record<string, string>;
  mcq: Record<string, number>;
  graphs: Record<string, GraphAnswer>;
};

export function emptyAnswers(): AnswerSet {
  return { shorts: {}, mcq: {}, graphs: {} };
}

export function toPublicQuestion(question: StoredQuestion): PublicQuestion {
  if (question.kind === "short") {
    return {
      id: question.id,
      kind: "short",
      section: question.section,
      prompt: question.prompt,
      points: question.points,
    };
  }
  if (question.kind === "mcq") {
    return {
      id: question.id,
      kind: "mcq",
      prompt: question.prompt,
      choices: question.choices,
      points: question.points,
    };
  }
  return {
    id: question.id,
    kind: "graph",
    prompt: question.prompt,
    points: question.points,
    graph: toPublicGraph(question.spec),
  };
}
