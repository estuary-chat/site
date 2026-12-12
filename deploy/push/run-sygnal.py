# Starts Sygnal (unmodified) with one asyncio event loop for both of its Twisted reactors.
#
# Sygnal installs a global asyncio reactor and runs a second one, and expects them to share the
# default event loop, as they did on older Python and Twisted. Twisted 25+ makes a new loop for
# each reactor when none is running (Python 3.14 has no implicit default loop), so the global
# reactor's loop never runs, and whatever Twisted's HTTP client schedules on it waits forever:
# pushes to Firebase hung. Giving both the same loop restores what Sygnal was written for.
#
# Goes to /opt/estuary-push/run-sygnal.py (see README.md).
import asyncio

from twisted.internet import asyncioreactor

loop = asyncio.new_event_loop()
asyncio.set_event_loop(loop)
_init = asyncioreactor.AsyncioSelectorReactor.__init__


def _shared_loop_init(self, eventloop=None):
    _init(self, eventloop if eventloop is not None else loop)


asyncioreactor.AsyncioSelectorReactor.__init__ = _shared_loop_init

from sygnal.sygnal import main  # noqa: E402 (after the reactor is set up)

main()
