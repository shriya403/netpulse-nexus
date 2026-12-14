"""Optional tracing; no raw prompts, logs, auth headers or exception content in spans."""
from contextlib import contextmanager
import os

@contextmanager
def span(name):
    try:
        from opentelemetry import trace
    except ImportError:
        yield
        return
    with trace.get_tracer('netpulse').start_as_current_span(name,record_exception=False,set_status_on_exception=False) as s:
        try: yield
        except Exception:
            from opentelemetry.trace import Status, StatusCode
            s.set_status(Status(StatusCode.ERROR))
            raise

def setup():
    mode=os.getenv('NETPULSE_OTEL','')
    if mode not in ('console','otlp'): return
    from opentelemetry import trace
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import ConsoleSpanExporter, BatchSpanProcessor
    from opentelemetry.sdk.resources import Resource
    p=TracerProvider(resource=Resource.create({'service.name':'netpulse-nexus'}))
    if mode=='otlp':
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
        exporter=OTLPSpanExporter()
    else: exporter=ConsoleSpanExporter()
    p.add_span_processor(BatchSpanProcessor(exporter)); trace.set_tracer_provider(p)
