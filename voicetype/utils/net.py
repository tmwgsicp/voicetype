"""
One TLS context for the whole process.
全进程共用一个 TLS 上下文。

httpx loads the whole CA bundle again for every transport it builds. With a system
proxy set, one OpenAI client builds three transports, and on Windows each load took
about 1.6 s, so creating the LLM client cost ~5 s of startup. Load it once, share it.
httpx 每建一个连接通道就重读一次证书库；开了系统代理时一个客户端要建三个，
Windows 上每次约 1.6 秒，启动被拖慢约 5 秒。这里只读一次，大家共用。
"""

import os
import ssl
from functools import lru_cache

import certifi


@lru_cache(maxsize=1)
def tls_context() -> ssl.SSLContext:
    # Honour SSL_CERT_FILE like httpx does with trust_env, else certifi's bundle.
    return ssl.create_default_context(cafile=os.environ.get("SSL_CERT_FILE") or certifi.where())


def llm_http_client(**kwargs):
    """An httpx client for AsyncOpenAI(http_client=...) that reuses the shared TLS context."""
    from openai import DefaultAsyncHttpxClient

    return DefaultAsyncHttpxClient(verify=tls_context(), **kwargs)
