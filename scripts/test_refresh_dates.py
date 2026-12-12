"""Exercise actual refresh date functions without executing its network job."""
import ast
import datetime
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import Mock


def day_assigner(resolve, datetime_module=datetime):
    tree = ast.parse(Path(__file__).with_name('refresh.py').read_text(encoding='utf-8'))
    function = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == 'build_day_assigner')
    namespace = {'datetime': datetime_module, 'block_at_timestamp': resolve}
    exec(compile(ast.Module(body=[function], type_ignores=[]), 'refresh.py', 'exec'), namespace)
    return namespace['build_day_assigner']


class RefreshDateTests(unittest.TestCase):
    def test_boundaries_remain_utc_on_a_non_utc_host(self):
        class LocalDateTime(datetime.datetime):
            def timestamp(self):
                if self.tzinfo is None:
                    return self.replace(tzinfo=datetime.timezone(datetime.timedelta(hours=-6))).timestamp()
                return super().timestamp()
        module = SimpleNamespace(datetime=LocalDateTime, timezone=datetime.timezone, timedelta=datetime.timedelta)
        resolve = Mock(side_effect=[100, 200, 300])
        assign = day_assigner(resolve, module)(datetime.date(2026, 12, 10), datetime.date(2026, 12, 12))
        expected = int(datetime.datetime(2026, 12, 10, tzinfo=datetime.timezone.utc).timestamp())
        self.assertEqual(resolve.call_args_list[0].args[0], expected)
        self.assertEqual(resolve.call_count, 3)  # Never binary-search beyond the current day.
        self.assertEqual(assign(199), '2026-12-10')
        self.assertEqual(assign(200), '2026-12-11')
        self.assertEqual(assign(10000), '2026-12-12')

    def test_failed_boundary_does_not_silently_merge_two_days(self):
        resolve = Mock(side_effect=[100, RuntimeError('RPC unavailable'), 300])
        with self.assertRaisesRegex(RuntimeError, 'RPC unavailable'):
            day_assigner(resolve)(datetime.date(2026, 12, 10), datetime.date(2026, 12, 12))

    def test_a_single_utc_day_needs_no_fictitious_future_boundary(self):
        assign = day_assigner(Mock(return_value=100))(datetime.date(2026, 12, 12), datetime.date(2026, 12, 12))
        self.assertEqual(assign(100), '2026-12-12')


if __name__ == '__main__':
    unittest.main()
