import { expect, it } from "vitest";
import { parseSpokenShift } from "./spoken-shift";

it.each<[string, number?, number?, number?, string?]>([
  ["произведени 4500 брак 20 престой 15 минути повреда", 4500, 20, 15, "FAILURE"],
  ["4500 произведени, 20 брак, 15 минути престой", 4500, 20, 15],
  ["4 500 бройки, брак 20, престой 15", 4500, 20, 15],
  ["Произведени четири хиляди и петстотин, брак двайсет и пет, престой половин час, липса на материал", 4500, 25, 30, "MATERIAL"],
  ["произведени 4 хиляди и 520 брак сто и двадесет престой един час и 15 минути", 4520, 120, 75],
  ["произведени хиляда двеста трийсет и четири без брак няма престой", 1234, 0, 0],
  ["произведени 5100 брак 40 няма престой", 5100, 40, 0],
  ["престой час и половина произведени 3000", 3000, undefined, 90],
  ["4500 20 15", 4500, 20, 15],
  ["пет хиляди сто деветнайсет", 5119, undefined, undefined],
  ["произведени осемстотин и единадесет", 811, undefined, undefined],
  ["престой 20 минути", undefined, undefined, 20],
  ["добър ден", undefined, undefined, undefined],
])("%s", (speech, total, scrap, stop, reason) => {
  const heard = parseSpokenShift(speech);
  expect([heard.total, heard.scrap, heard.stop, heard.reason]).toEqual([total, scrap, stop, reason]);
});
