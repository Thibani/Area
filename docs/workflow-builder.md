# Workflow builder (web)

How a user builds a workflow in the browser, and why it is a **step-list form** rather than a canvas
(#25). The format it produces and the rules it must follow are in
[ADR-0003](adr/0003-workflow-engine.md).

Code: `web/src/views/WorkflowBuilderView.vue`, with `components/ReactionEditor.vue`,
`components/ParamFields.vue` and `builder.ts`.

## What the user sees

One vertical list, read from top to bottom in the order the server runs it:

1. **Name** of the workflow.
2. **Trigger**: one select listing every action of every service, then its param fields.
3. **Reactions**, added with "Add a reaction"; each one is a service reaction and its param fields.
4. Optionally **one condition**, added with "Add a condition": left value, operator, right value, then two
   lists of reactions, **then** (at least one) and **else** (may be empty).

The structure the server accepts is the structure the form can produce:

- the condition button disappears once there is one condition, and new reactions are inserted **before**
  it, so it always stays last;
- a branch only offers "Add a reaction", so a condition can't be nested;
- under each text param, a select lists the values published by the nodes that run **before** it
  (`{{trigger.fired_at}}`…) and inserts the reference; the condition lists them under its fields, to type
  in.

Nothing is hard-coded: services, actions, reactions, param fields (text, number or checkbox, required
marker, description) and published keys all come from `GET /about.json`. A new service on the server
appears in the builder with no web change.

On save, the server validates the whole workflow. If it refuses, its errors are shown in a list at the
bottom of the form, each with the path of the field (`steps[1].params.webhook_url: …`).

## Why a step-list form

The subject's workflows are a **line**: one trigger, reactions in order, at most one condition, whose two
branches end the workflow. A list is that shape exactly, so the form can't express a workflow the server
would refuse for its structure.

| Option                                   | For                                                                                                           | Against                                                                                                                                                                                                                                        | Verdict                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| **Step-list form** (chosen)              | Same shape as the format; plain HTML controls; works with keyboard and screen readers; same layout on a phone | Can't draw graphs, which we don't support anyway                                                                                                                                                                                               | **Chosen**                     |
| Canvas node editor (Vue Flow, Drawflow…) | Looks like n8n or Zapier; shows the flow visually                                                             | Lets the user draw what the engine refuses (cycles, merges, several conditions), so it needs extra rules or produces errors at save; a new dependency; drag and drop needs a full keyboard alternative to be accessible; poor on small screens | Rejected                       |
| Raw JSON editor                          | Almost no code                                                                                                | Users must know the format and the ids; no help for references; errors only at save                                                                                                                                                            | Rejected, fine as a debug tool |
| Step-by-step wizard                      | Guides first-time users                                                                                       | Editing step 2 of a saved workflow means going through the wizard again; hides the whole workflow                                                                                                                                              | Rejected                       |

## Accessibility

- Every node is a `fieldset` with a `legend`, and every field has a `label` plus its description linked
  with `aria-describedby`.
- Adding a node moves the focus to its first field.
- Save errors are in a `role="alert"` region, so screen readers announce them.

## Limits

- Steps can't be reordered: remove and add them again.
- References are inserted in text fields only. Number and checkbox params take a literal value (ADR-0003,
  _Consequences_).
- The form shows the server's errors after a save; it does not check params as you type, except for the
  `required` fields.
