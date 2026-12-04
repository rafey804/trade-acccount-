"""
Institutional SMC / ICT Strategy Suite.
"""

from .base import BaseStrategy
from .strategy_1_ict_killzone import Strategy_1_ICT_2022_Killzone
from .strategy_2_smc_ob_fvg import Strategy_2_SMC_OB_FVG_Inducement
from .strategy_3_asian_range import Strategy_3_Asian_Range_Manipulation
from .strategy_4_silver_bullet import Strategy_4_NY_Silver_Bullet
from .strategy_5_htf_reversal import Strategy_5_HTF_Liquidity_Sweep_Reversal
from .strategy_6_user_liquidity import Strategy_6_User_Liquidity_Sweep
from .strategy_7_mtf_high_winrate import Strategy_7_MTF_High_WinRate

ALL_STRATEGIES = [
    Strategy_1_ICT_2022_Killzone,
    Strategy_2_SMC_OB_FVG_Inducement,
    Strategy_3_Asian_Range_Manipulation,
    Strategy_4_NY_Silver_Bullet,
    Strategy_5_HTF_Liquidity_Sweep_Reversal,
    Strategy_6_User_Liquidity_Sweep,
    Strategy_7_MTF_High_WinRate,
]

__all__ = [
    "BaseStrategy",
    "Strategy_1_ICT_2022_Killzone",
    "Strategy_2_SMC_OB_FVG_Inducement",
    "Strategy_3_Asian_Range_Manipulation",
    "Strategy_4_NY_Silver_Bullet",
    "Strategy_5_HTF_Liquidity_Sweep_Reversal",
    "Strategy_6_User_Liquidity_Sweep",
    "Strategy_7_MTF_High_WinRate",
    "ALL_STRATEGIES",
]

