import contextlib, io, sys, time, traceback

def run(code, stdin):
    out = io.StringIO()
    sys.stdin = io.StringIO(stdin)
    end = time.time() + 10

    def watch(*_):
        if time.time() > end:
            raise TimeoutError("Stopped after 10 seconds")
        return watch

    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            sys.settrace(watch)
            exec(code, {"__name__": "__main__"})
        except BaseException:
            traceback.print_exc(limit=-1)
        finally:
            sys.settrace(None)
    return out.getvalue()[:20000]
