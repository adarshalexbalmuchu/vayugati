import pytest


@pytest.fixture(autouse=True)
def _delhi_on(monkeypatch):
    """The Delhi service is switched off by default (config.DELHI_ENABLED); its tests run with it on, test_delhi_off.py with it off."""
    from app import config
    monkeypatch.setattr(config, "DELHI_ENABLED", True)


@pytest.fixture(autouse=True)
def _isolated_forecast_model_cache(tmp_path, monkeypatch):
    """forecast_global caches fitted models on disk; tests must never read a
    model a real run left behind."""
    from app import forecast_global
    monkeypatch.setattr(forecast_global, "CACHE_DIR", tmp_path / "models")


@pytest.fixture(autouse=True)
def _no_weather_network(monkeypatch):
    """The forecaster fetches ECMWF forecasts and reads local weather
    archives; tests must neither touch the network nor depend on files a real
    run left behind."""
    import pandas as pd

    from app import forecast, weather_archive
    monkeypatch.setattr(forecast, "_forecast_weather_frames", lambda *a, **k: (None, None))
    monkeypatch.setattr(weather_archive, "frame_before", lambda *a, **k: pd.DataFrame())
