class _Any:
    def __getattr__(self, n): return _Any()
    def __call__(self, *a, **k): return _Any()
app = _Any(); app.tempdir = '.'
data = context = ops = types = _Any()
