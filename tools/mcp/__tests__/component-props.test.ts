/*
 * validate_usage and get_component against each component's own props.
 *
 * A folder exports several components (Card, CardHeader and Stat share one
 * passport) and the passport's `props` is the union over all of them. Read
 * whole, it said Card takes `title` and requires Stat's `label` and `value`,
 * and DataGrid required AskGrid's `agent`. validate_usage then reached its
 * required-prop check, which referenced a variable that no longer existed,
 * and every Card or DataGrid check crashed with "rawAttrs is not defined".
 */
import { describe, expect, it } from "vitest";

type Issue = { component: string; prop: string; problem: string };
type Prop = { name: string; type?: string; required?: boolean; values?: string[]; default?: unknown };

// eslint-disable-next-line @typescript-eslint/no-require-imports
const server = require("../server.cjs") as {
  validateUsage: (code: string) => { issues: Issue[]; ok: boolean; checked: { component: string }[] };
  getComponent: (name: string) => {
    component: string;
    note?: string;
    props: Prop[];
    events: { name: string; signature?: string }[];
  };
};

const issuesOf = (code: string) => server.validateUsage(code).issues;
const names = (props: Prop[]) => props.map((p) => p.name);

describe("validate_usage", () => {
  it("checks Card and DataGrid without throwing", () => {
    expect(() => server.validateUsage(`<Card variant="outlined">x</Card>`)).not.toThrow();
    expect(issuesOf(`<Card variant="outlined"><CardHeader title="Revenue" /><CardBody>x</CardBody></Card>`)).toEqual([]);
    expect(issuesOf(`<DataGrid columns={cols} data={rows} />`)).toEqual([]);
  });

  it("reports a missing required prop of the component used, not of its siblings", () => {
    expect(issuesOf(`<DataGrid columns={cols} />`)).toEqual([
      { component: "DataGrid", prop: "data", problem: "required prop is missing" },
    ]);
    expect(issuesOf(`<Stat label="Revenue" />`)).toEqual([
      { component: "Stat", prop: "value", problem: "required prop is missing" },
    ]);
    // Tab requires `value`; Tabs does not. Empty requires `title`; Skeleton does not.
    expect(issuesOf(`<Tabs defaultValue="a"><Tab value="a">A</Tab></Tabs>`)).toEqual([]);
    expect(issuesOf(`<Skeleton />`)).toEqual([]);
  });

  it("does not report a required prop a spread could supply", () => {
    expect(issuesOf(`<Stat {...stat} />`)).toEqual([]);
    expect(issuesOf(`<DataGrid { ...grid } columns={cols} />`)).toEqual([]);
  });

  it("treats children written between the tags as present", () => {
    expect(issuesOf(`<Menu trigger={<Button>Open</Button>}><MenuItem>Edit</MenuItem></Menu>`)).toEqual([]);
  });

  it("refuses a sibling's prop", () => {
    expect(issuesOf(`<Card title="Revenue">x</Card>`)).toMatchObject([
      { component: "Card", prop: "title", problem: "not a prop of this component" },
    ]);
  });
});

describe("get_component", () => {
  it("gives Card its own props only, and names the others", () => {
    const card = server.getComponent("Card");
    expect(card.component).toBe("Card");
    expect(names(card.props)).not.toContain("title");
    expect(names(card.props)).not.toContain("label");
    expect(card.props.filter((p) => p.required)).toEqual([]);
    expect(card.note).toMatch(/CardHeader, Stat/);
  });

  it("answers for the component asked for", () => {
    const stat = server.getComponent("Stat");
    expect(stat.component).toBe("Stat");
    expect(stat.props.filter((p) => p.required).map((p) => p.name).sort()).toEqual(["label", "value"]);
    expect(names(server.getComponent("CardHeader").props)).toContain("title");
  });

  it("uses each component's own type where they differ", () => {
    const circular = server.getComponent("CircularProgress").props.find((p) => p.name === "size");
    const linear = server.getComponent("Progress").props.find((p) => p.name === "size");
    expect(circular).toMatchObject({ default: 44 });
    expect(circular?.values).toBeUndefined();
    expect(linear?.values).toEqual(["lg", "md", "sm"]);

    const range = server.getComponent("DateRangePicker").events.find((e) => e.name === "onChange");
    expect(range?.signature).toMatch(/range: DateRange/);
    const single = server.getComponent("DatePicker").events.find((e) => e.name === "onChange");
    expect(single?.signature).toMatch(/date: Date \| null/);
  });

  it("is unchanged for a folder with one component", () => {
    const button = server.getComponent("Button");
    expect(button.note).toBeUndefined();
    expect(button.props.length).toBeGreaterThan(10);
  });
});
