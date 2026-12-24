// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { loadReadIds, markIdsRead } from "./notificationReadState";

describe("notification read state", () => {
  beforeEach(() => localStorage.clear());

  it("remembers read notifications separately for each user", () => {
    expect(markIdsRead(1, ["a"], ["a", "b"])).toEqual(["a"]);
    expect(markIdsRead(1, ["a", "b"], ["a", "b"])).toEqual(["a", "b"]);
    expect(loadReadIds(1)).toEqual(["a", "b"]);
    expect(loadReadIds(2)).toEqual([]);
  });

  it("drops ids that left the feed and survives corrupted storage", () => {
    markIdsRead(1, ["old"], ["old"]);
    expect(markIdsRead(1, ["new"], ["new"])).toEqual(["new"]);
    localStorage.setItem("ledgerly-read-notifications-1", "{broken");
    expect(loadReadIds(1)).toEqual([]);
  });
});
