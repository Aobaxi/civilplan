import itertools
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import ezdxf

from gantt_dxf import build
from schedule import load, plan


def fixture(*times, mode="nonrhythmic"):
    return {"processes": [{"name": "P" + str(i), "durations": list(t)}
                          for i, t in enumerate(times)], "mode": mode}


class ScheduleTests(unittest.TestCase):
    def test_published_examples(self):
        for name, steps, days, crews, count in (
            ('pavement', [2, 2], 12, 3, 4),
            ('drainage', [2], 22, 6, 6),
        ):
            with self.subTest(name=name):
                data = load(Path(__file__).parent / 'examples' / (name + '.json'))
                rows, actual, total = plan(data)
                self.assertEqual((actual, total, len(rows)), (steps, days, crews))
                finish = [segment * 2 for segment in range(count)]
                for _, segments in rows:
                    for segment, start, duration in segments:
                        self.assertEqual(finish[segment], start)
                        finish[segment] = start + duration
                self.assertEqual(max(finish), days)
                self.assertEqual(sum(len(tasks) for _, tasks in rows), count * 3)

    def test_example(self):
        rows, steps, days = plan(load(Path(__file__).parent / "examples/culverts.json"))
        self.assertEqual(steps, [4, 6, 4])
        self.assertEqual(days, 36)
        self.assertEqual([s[0][1] for _, s in rows], [0, 4, 10, 14])
        self.assertEqual(rows[-1][1][-1], (3, 31, 5))

    def test_fixed(self):
        rows, steps, days = plan(fixture([2]*4, [2]*4, [2]*4, mode="fixed"))
        self.assertEqual((steps, days), ([2, 2], 12))
        self.assertEqual(rows[2][1][-1], (3, 10, 2))

    def test_multiple(self):
        rows, steps, days = plan(fixture([4]*4, [6]*4, [2]*4, mode="multiple"))
        self.assertEqual((len(rows), steps, days), (6, [2], 18))
        self.assertEqual(rows[0][1], [(0, 0, 4), (2, 4, 4)])
        self.assertEqual(rows[1][1], [(1, 2, 4), (3, 6, 4)])
        self.assertEqual(rows[-1][1][-1], (3, 16, 2))

    def test_two_processes_against_day_search(self):
        # Exhaust 729 schedules. Search for the first feasible integer start.
        for times in itertools.product(range(1, 4), repeat=6):
            a, b = times[:3], times[3:]
            rows, steps, days = plan(fixture(a, b))
            earliest = next(k for k in range(sum(a)+1)
                            if all(k+sum(b[:i]) >= sum(a[:i+1]) for i in range(3)))
            self.assertEqual(steps, [earliest])
            self.assertEqual(days, earliest+sum(b))
            for first, second in zip(rows[0][1], rows[1][1]):
                self.assertLessEqual(first[1]+first[2], second[1])

    def test_bad_data(self):
        for data in [{}, fixture([]), fixture([2, 0]), fixture([1.2]), fixture([True]),
                     fixture([2], [3, 3]), fixture([1], mode="other"),
                     fixture([2, 2], [3, 3], mode="fixed"),
                     fixture([2, 3], [3, 3], mode="multiple"),
                     dict(fixture([1, 2]), labels=["A"])]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                plan(data)

    def test_saved_dxf(self):
        data = load(Path(__file__).parent / "examples/culverts.json")
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "result.dxf"
            rows, steps, days = build(data, path)
            doc = ezdxf.readfile(path)
            audit = doc.audit()
            self.assertFalse(audit.errors or audit.fixes)
            self.assertEqual((rows, steps, days), plan(data))
            bars = list(doc.modelspace().query('LWPOLYLINE[layer=="BAR"]'))
            self.assertEqual(len(bars), 16)
            self.assertEqual([(b[0][0], b[1][0]) for b in bars],
                             [(t, t+d) for _, spans in rows for _, t, d in spans])
            texts = [e.dxf.text for e in doc.modelspace().query("TEXT")]
            self.assertIn("T = 36 天", texts)
            self.assertIn("安装盖板", texts)


if __name__ == "__main__":
    unittest.main()
