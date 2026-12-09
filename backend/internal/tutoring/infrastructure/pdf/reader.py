"""Embedded, one-shot parser. stdin and stdout are private pipes to the API."""
import io
import logging
import os
import sys
import threading

MEMORY = 256 * 1024 * 1024
MAX_TEXT = 256 * 1024

def limit_memory():
    if os.name != "nt":
        import resource
        resource.setrlimit(resource.RLIMIT_CPU, (4, 5))
        resource.setrlimit(resource.RLIMIT_AS, (MEMORY, MEMORY))
        return
    import ctypes as c
    from ctypes import wintypes as w
    class Basic(c.Structure):
        _fields_ = [("times", c.c_int64 * 2), ("flags", w.DWORD),
                    ("min_ws", c.c_size_t), ("max_ws", c.c_size_t),
                    ("active", w.DWORD), ("affinity", c.c_size_t),
                    ("priority", w.DWORD), ("scheduling", w.DWORD)]
    class Extended(c.Structure):
        _fields_ = [("basic", Basic), ("io", c.c_uint64 * 6),
                    ("process_memory", c.c_size_t), ("job_memory", c.c_size_t),
                    ("peak_process", c.c_size_t), ("peak_job", c.c_size_t)]
    k = c.WinDLL("kernel32", use_last_error=True)
    k.CreateJobObjectW.restype = w.HANDLE
    job = w.HANDLE(k.CreateJobObjectW(None, None))
    info = Extended()
    info.basic.flags = 0x102  # Per-process memory and user CPU time
    info.basic.times[0] = 4 * 10_000_000
    info.process_memory = MEMORY
    if not job or not k.SetInformationJobObject(job, 9, c.byref(info), c.sizeof(info)) or not k.AssignProcessToJobObject(job, w.HANDLE(-1)):
        raise OSError("parser resource isolation unavailable")

limit_memory()
# The Windows virtual-environment launcher may outlive its parent command.
watchdog = threading.Timer(4.8, lambda: os._exit(42))
watchdog.daemon = True
watchdog.start()
from pypdf import PdfReader
logging.disable(logging.CRITICAL)

def read():
    reader = PdfReader(io.BytesIO(sys.stdin.buffer.read()), strict=False)
    if reader.is_encrypted or len(reader.pages) > 40:
        return None
    output = bytearray()
    for page in reader.pages:
        line = page.extract_text(extraction_mode="layout").encode("utf-8")
        if len(output) + len(line) + 1 > MAX_TEXT:
            return None
        output.extend(line + b"\f")
    return output

try:
    result = read()
except (MemoryError, RecursionError, ValueError, TypeError, IndexError, KeyError, OverflowError, UnicodeError, OSError):
    result = None
except Exception as error:
    from pypdf.errors import PyPdfError
    if not isinstance(error, PyPdfError):
        raise
    result = None
if result is None:
    sys.exit(42)
sys.stdout.buffer.write(result)
