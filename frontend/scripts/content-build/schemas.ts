import { z } from "zod"

import type {
  Scene,
  SceneLightFlowTraversal,
  SelfCheckQuestion,
} from "@shared/content/types"

export const contentIdSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

const markdownContentRefSchema = z
  .string()
  .min(1)
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.md$/,
    "contentRef must be a Markdown file in the same Scene directory"
  )

const gridCoordinateSchema = z.number().int().min(1).max(5)
const gridSpanSchema = z.number().int().min(1).max(5)
const portSideSchema = z.enum(["top", "right", "bottom", "left"])

const sceneNodeSchema = z
  .object({
    label: z.string().min(1),
    row: gridCoordinateSchema,
    col: gridCoordinateSchema,
    rowSpan: gridSpanSchema.default(1),
    colSpan: gridSpanSchema.default(1),
    childSceneId: contentIdSchema.optional(),
    navigateToSceneId: contentIdSchema.optional(),
    description: z.string().min(1).optional(),
    contentRef: markdownContentRefSchema.optional(),
  })
  .strict()
  .superRefine((node, context) => {
    if (node.childSceneId && node.navigateToSceneId) {
      context.addIssue({
        code: "custom",
        path: ["navigateToSceneId"],
        message: "Use either childSceneId or navigateToSceneId, not both",
      })
    }
    if (node.description && node.contentRef) {
      context.addIssue({
        code: "custom",
        path: ["contentRef"],
        message: "Use either description or contentRef, not both",
      })
    }
    if (
      (node.description || node.contentRef) &&
      (node.childSceneId || node.navigateToSceneId)
    ) {
      context.addIssue({
        code: "custom",
        path: [node.description ? "description" : "contentRef"],
        message: "Topic explanations are only supported on leaf nodes",
      })
    }
  })

const sceneEdgeSchema = z
  .object({
    id: contentIdSchema.optional(),
    from: contentIdSchema,
    to: contentIdSchema,
    bidirectional: z.boolean().optional(),
    label: z.string().min(1).optional(),
    reverseLabel: z.string().min(1).optional(),
    variant: z.enum(["flow", "supporting", "return"]).optional(),
    fromSide: portSideSchema.optional(),
    toSide: portSideSchema.optional(),
    labelSide: portSideSchema.optional(),
  })
  .strict()
  .refine(
    (edge) => edge.reverseLabel === undefined || edge.bidirectional === true,
    {
      path: ["reverseLabel"],
      message: "reverseLabel requires bidirectional: true",
    }
  )

type SceneEdgeSource = z.infer<typeof sceneEdgeSchema>

const sceneAreaSchema = z
  .object({
    label: z.string().min(1),
    row: gridCoordinateSchema,
    col: gridCoordinateSchema,
    rowSpan: gridSpanSchema,
    colSpan: gridSpanSchema,
    contentRef: markdownContentRefSchema.optional(),
  })
  .strict()

const lightFlowEdgeReferenceSchema = z.union([
  contentIdSchema,
  z.tuple([contentIdSchema, contentIdSchema]),
])

type LightFlowEdgeReference = z.infer<typeof lightFlowEdgeReferenceSchema>

const sceneLightFlowSchema = z
  .object({
    label: z.string().trim().min(1).optional(),
    stages: z
      .array(
        z
          .object({
            edges: z.array(lightFlowEdgeReferenceSchema).min(1),
          })
          .strict()
      )
      .min(1),
  })
  .strict()

export const sceneDocumentSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    keywords: z.array(z.string().trim().min(1)).min(1).optional(),
    areas: z.record(contentIdSchema, sceneAreaSchema).default({}),
    nodes: z.record(contentIdSchema, sceneNodeSchema),
    edges: z.array(sceneEdgeSchema).default([]),
    lightFlows: z.record(contentIdSchema, sceneLightFlowSchema).optional(),
  })
  .strict()
  .superRefine((scene, context) => {
    for (const [areaId, area] of Object.entries(scene.areas)) {
      if (area.contentRef && scene.nodes[areaId]) {
        context.addIssue({
          code: "custom",
          path: ["areas", areaId, "contentRef"],
          message: `Area with explanation conflicts with Node ID in this Scene: ${areaId}`,
        })
      }
      if (area.row + area.rowSpan - 1 > 5) {
        context.addIssue({
          code: "custom",
          path: ["areas", areaId, "rowSpan"],
          message: `Area exceeds row 5: starts at ${area.row} with span ${area.rowSpan}`,
        })
      }
      if (area.col + area.colSpan - 1 > 5) {
        context.addIssue({
          code: "custom",
          path: ["areas", areaId, "colSpan"],
          message: `Area exceeds column 5: starts at ${area.col} with span ${area.colSpan}`,
        })
      }
    }
    const occupiedCells = new Map<string, string>()
    for (const [nodeId, node] of Object.entries(scene.nodes)) {
      if (node.row + node.rowSpan - 1 > 5) {
        context.addIssue({
          code: "custom",
          path: ["nodes", nodeId, "rowSpan"],
          message: `Topic exceeds row 5: starts at ${node.row} with span ${node.rowSpan}`,
        })
      }
      if (node.col + node.colSpan - 1 > 5) {
        context.addIssue({
          code: "custom",
          path: ["nodes", nodeId, "colSpan"],
          message: `Topic exceeds column 5: starts at ${node.col} with span ${node.colSpan}`,
        })
      }
      for (let row = node.row; row < node.row + node.rowSpan; row += 1) {
        for (let col = node.col; col < node.col + node.colSpan; col += 1) {
          const cell = `${row},${col}`
          const occupant = occupiedCells.get(cell)
          if (occupant) {
            context.addIssue({
              code: "custom",
              path: ["nodes", nodeId],
              message: `Grid cell ${cell} is already occupied by ${occupant}`,
            })
          }
          occupiedCells.set(cell, nodeId)
        }
      }
    }
    scene.edges.forEach((edge, index) => {
      if (!scene.nodes[edge.from]) {
        context.addIssue({
          code: "custom",
          path: ["edges", index, "from"],
          message: `Unknown node: ${edge.from}`,
        })
      }
      if (!scene.nodes[edge.to]) {
        context.addIssue({
          code: "custom",
          path: ["edges", index, "to"],
          message: `Unknown node: ${edge.to}`,
        })
      }
    })

    const { edgeIndexesByExplicitId, resolve } = lightFlowEdgeResolver(
      scene.edges
    )
    const edgeIndexesByRuntimeId = new Map<string, number[]>()
    scene.edges.forEach((edge, index) => {
      const runtimeId = sceneEdgeRuntimeId(edge, index)
      if (scene.nodes[runtimeId]) {
        context.addIssue({
          code: "custom",
          path: edge.id ? ["edges", index, "id"] : ["edges", index],
          message: `Edge runtime ID conflicts with Node ID in this Scene: ${runtimeId}`,
        })
      }
      const runtimeIndexes = edgeIndexesByRuntimeId.get(runtimeId) ?? []
      runtimeIndexes.push(index)
      edgeIndexesByRuntimeId.set(runtimeId, runtimeIndexes)
    })

    for (const [edgeId, indexes] of edgeIndexesByExplicitId) {
      if (indexes.length < 2) continue
      for (const index of indexes) {
        context.addIssue({
          code: "custom",
          path: ["edges", index, "id"],
          message: `Edge ID is duplicated in this Scene: ${edgeId}`,
        })
      }
    }

    for (const [runtimeId, indexes] of edgeIndexesByRuntimeId) {
      if (indexes.length < 2) continue
      for (const index of indexes) {
        context.addIssue({
          code: "custom",
          path: ["edges", index, scene.edges[index].id ? "id" : "from"],
          message: `Edge runtime ID collides in this Scene: ${runtimeId}`,
        })
      }
    }

    const lightFlows = Object.entries(scene.lightFlows ?? {})
    if (lightFlows.length > 1) {
      const labels = new Map<string, string>()
      for (const [flowId, flow] of lightFlows) {
        if (!flow.label) {
          context.addIssue({
            code: "custom",
            path: ["lightFlows", flowId, "label"],
            message:
              "A label is required when a Scene has multiple Light Flows",
          })
          continue
        }
        const previousFlowId = labels.get(flow.label)
        if (previousFlowId) {
          context.addIssue({
            code: "custom",
            path: ["lightFlows", flowId, "label"],
            message: `Light Flow label is already used by ${previousFlowId}: ${flow.label}`,
          })
        } else {
          labels.set(flow.label, flowId)
        }
      }
    }

    for (const [flowId, flow] of lightFlows) {
      flow.stages.forEach((stage, stageIndex) => {
        const resolvedTraversals = new Set<string>()
        stage.edges.forEach((reference, edgeIndex) => {
          const path = [
            "lightFlows",
            flowId,
            "stages",
            stageIndex,
            "edges",
            edgeIndex,
          ]
          if (typeof reference !== "string") {
            let unknownNode = false
            reference.forEach((nodeId, index) => {
              if (scene.nodes[nodeId]) return
              unknownNode = true
              context.addIssue({
                code: "custom",
                path: [...path, index],
                message: `Light Flow references unknown node: ${nodeId}`,
              })
            })
            if (unknownNode) return
          }

          const traversal = resolve(reference)
          if (!traversal || traversal === "ambiguous") {
            const message =
              typeof reference === "string"
                ? `Light Flow references unknown Edge ID: ${reference}`
                : traversal === "ambiguous"
                  ? `Light Flow Edge reference is ambiguous: ${reference.join(" -> ")}`
                  : `Light Flow references unknown Edge: ${reference.join(" -> ")}`
            context.addIssue({ code: "custom", path, message })
            return
          }

          const direction = traversal.reversed ? " (reverse)" : ""
          const key = `${traversal.edgeId}${direction}`
          if (resolvedTraversals.has(key)) {
            context.addIssue({
              code: "custom",
              path,
              message: `Light Flow stage repeats Edge: ${key}`,
            })
          }
          resolvedTraversals.add(key)
        })
      })
    }
  })

export const sceneQuizSchema = z
  .array(
    z
      .object({
        question: z.string().min(1),
        answer: z.string().min(1),
      })
      .strict()
  )
  .min(1)

export type SceneSourceDocument = z.infer<typeof sceneDocumentSchema>

export type SceneDocument = SceneSourceDocument & {
  id: string
}

export type SceneDerivedMetadata = {
  slug: string
  parentId?: string
}

/** 명시적 작성 ID를 우선하고, 없으면 작성 순서를 포함한 runtime Edge ID를 만든다. */
function sceneEdgeRuntimeId(
  edge: Pick<SceneEdgeSource, "id" | "from" | "to">,
  index: number
) {
  return edge.id ?? `edge-${edge.from}-${edge.to}-${index + 1}`
}

/** 순서가 일치하는 Edge가 없을 때만 양방향 Edge를 역방향으로 참조한다. */
function lightFlowEdgeResolver(edges: readonly SceneEdgeSource[]) {
  const edgeIndexesByExplicitId = new Map<string, number[]>()
  const edgesByPair = new Map<string, number[]>()
  const pair = (from: string, to: string) => `${from}\u0000${to}`
  const addIndex = (map: Map<string, number[]>, key: string, index: number) => {
    const indexes = map.get(key) ?? []
    indexes.push(index)
    map.set(key, indexes)
  }

  edges.forEach((edge, index) => {
    if (edge.id) addIndex(edgeIndexesByExplicitId, edge.id, index)
    addIndex(edgesByPair, pair(edge.from, edge.to), index)
  })

  function resolve(
    reference: LightFlowEdgeReference
  ): SceneLightFlowTraversal | "ambiguous" | undefined {
    let reversed = false
    let matches: number[] | undefined
    if (typeof reference === "string") {
      matches = edgeIndexesByExplicitId.get(reference)
    } else {
      const [from, to] = reference
      matches = edgesByPair.get(pair(from, to))
      if (!matches) {
        matches = edgesByPair
          .get(pair(to, from))
          ?.filter((index) => edges[index].bidirectional)
        reversed = true
      }
    }

    if (!matches?.length) return undefined
    if (matches.length > 1) return "ambiguous"

    const index = matches[0]
    const edgeId = sceneEdgeRuntimeId(edges[index], index)
    return reversed ? { edgeId, reversed: true } : { edgeId }
  }

  return { edgeIndexesByExplicitId, resolve }
}

/** Scene 문서에서 Child Scene 참조를 추출한다. */
export function sceneDocumentChildren(document: SceneDocument) {
  return Object.entries(document.nodes).flatMap(([nodeId, node]) =>
    node.childSceneId ? [{ nodeId, childSceneId: node.childSceneId }] : []
  )
}

/** 검증된 작성 문서와 파생 메타데이터를 런타임 Scene 모델로 변환한다. */
export function normalizeSceneDocument(
  document: SceneDocument,
  metadata: SceneDerivedMetadata,
  selfCheckQuiz?: SelfCheckQuestion[]
): Scene {
  const { resolve } = lightFlowEdgeResolver(document.edges)

  return {
    id: document.id,
    title: document.title,
    summary: document.summary,
    ...(document.keywords ? { keywords: document.keywords } : {}),
    ...metadata,
    layout: { columns: 5, rows: 5 },
    areas: Object.entries(document.areas).map(([id, area]) => ({
      id,
      label: area.label,
      grid: { row: area.row, col: area.col },
      rowSpan: area.rowSpan,
      colSpan: area.colSpan,
      hasExplanation: Boolean(area.contentRef),
    })),
    elements: [
      ...Object.entries(document.nodes).map(([id, node]) => ({
        id,
        kind: "node" as const,
        label: node.label,
        grid: {
          row: node.row,
          col: node.col,
          rowSpan: node.rowSpan,
          colSpan: node.colSpan,
        },
        ...(node.childSceneId ? { targetSceneId: node.childSceneId } : {}),
        ...(node.navigateToSceneId
          ? { navigateToSceneId: node.navigateToSceneId }
          : {}),
      })),
      ...document.edges.map((edge, index) => ({
        id: sceneEdgeRuntimeId(edge, index),
        kind: "edge" as const,
        fromElementId: edge.from,
        toElementId: edge.to,
        ...(edge.bidirectional ? { bidirectional: true } : {}),
        ...(edge.label ? { label: edge.label } : {}),
        ...(edge.reverseLabel ? { reverseLabel: edge.reverseLabel } : {}),
        ...(edge.variant ? { variant: edge.variant } : {}),
        ...(edge.fromSide ? { fromSide: edge.fromSide } : {}),
        ...(edge.toSide ? { toSide: edge.toSide } : {}),
        ...(edge.labelSide ? { labelSide: edge.labelSide } : {}),
      })),
    ],
    ...(document.lightFlows
      ? {
          lightFlows: Object.entries(document.lightFlows).map(([id, flow]) => ({
            id,
            ...(flow.label ? { label: flow.label } : {}),
            stages: flow.stages.map((stage) => ({
              traversals: stage.edges.map((reference) => {
                const traversal = resolve(reference)
                if (!traversal || traversal === "ambiguous") {
                  throw new Error(
                    `Light Flow ${id} references unavailable Edge: ${typeof reference === "string" ? reference : `${reference[0]} -> ${reference[1]}`}`
                  )
                }
                return traversal
              }),
            })),
          })),
        }
      : {}),
    ...(selfCheckQuiz ? { selfCheckQuiz } : {}),
  }
}

/** 알 수 없는 입력을 검증된 Scene 작성 문서로 파싱한다. */
export function parseSceneDocument(input: unknown): SceneSourceDocument {
  return sceneDocumentSchema.parse(input)
}

/** 알 수 없는 입력을 Scene 퀴즈 목록으로 검증한다. */
export function parseSceneQuiz(input: unknown): SelfCheckQuestion[] {
  return sceneQuizSchema.parse(input)
}
