--! @file
--! @brief Clean VHDL-2008 fixture demonstrating Doxygen comments, packages, entities, and HDL literals.
--! @satisfies REQ-012, REQ-013, REQ-965

library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

--! @brief Shared counter types and arithmetic helpers.
--! @satisfies REQ-013
package fixture_vhdl_pkg is
  --! @brief Default counter width in bits.
  constant C_DEFAULT_WIDTH : positive := 8;

  --! @brief Two-state FSM mode enumeration.
  type fsm_state_t is (
    ST_IDLE,
    ST_RUN,
    ST_DONE
  );

  --! @brief Packed counter status record.
  type counter_status_t is record
    active : std_logic;
    full   : std_logic;
  end record counter_status_t;

  --! @brief Byte vector subtype alias.
  subtype byte_vec_t is std_logic_vector(7 downto 0);

  --! @brief Computes the saturated next unsigned value.
  --! @param[in] cur_i Current unsigned value.
  --! @return Saturated incremented unsigned value.
  --! @satisfies REQ-012
  function sat_increment(cur_i : unsigned) return unsigned;
end package fixture_vhdl_pkg;

--! @brief Package body implementing fixture_vhdl_pkg subprograms.
--! @satisfies REQ-013
package body fixture_vhdl_pkg is
  function sat_increment(cur_i : unsigned) return unsigned is
    constant C_MAX : unsigned(cur_i'range) := (others => '1');
  begin
    if cur_i = C_MAX then
      return C_MAX;
    end if;
    return cur_i + 1;
  end function sat_increment;
end package body fixture_vhdl_pkg;

library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;
use work.fixture_vhdl_pkg.all;

/**
 * @brief Parameterized saturating counter in VHDL-2008.
 * @details Resets count_o to zero when rst_ni is '0' and saturates at all-ones when en_i is '1'.
 * @param[in] G_WIDTH Counter bit width (positive integer).
 * @param[in] clk_i Rising-edge clock input.
 * @param[in] rst_ni Active-low synchronous reset input.
 * @param[in] en_i Count enable strobe.
 * @param[out] count_o Registered counter output vector.
 * @satisfies REQ-012, REQ-013, REQ-965
 */
entity fixture_vhdl is
  generic (
    G_WIDTH : positive := C_DEFAULT_WIDTH --!< Counter bit width generic.
  );
  port (
    clk_i   : in  std_logic;                                --!< Rising-edge clock input.
    rst_ni  : in  std_logic;                                --!< Active-low synchronous reset.
    en_i    : in  std_logic;                                --!< Count enable signal.
    count_o : out std_logic_vector(G_WIDTH - 1 downto 0)    /**< Registered counter output. */
  );
end entity fixture_vhdl;

--! @brief RTL architecture for fixture_vhdl.
--! @satisfies REQ-013
architecture rtl of fixture_vhdl is
  signal count_r : unsigned(G_WIDTH - 1 downto 0) := (others => '0'); --!< Internal counter register.
begin
  --! @brief Synchronous counter update process using tick attributes and char literals.
  --! @satisfies REQ-012
  p_counter : process (clk_i) is
  begin
    if clk_i'event and clk_i = '1' then
      if rst_ni = '0' then
        count_r <= (others => '0');
      elsif en_i = '1' then
        count_r <= sat_increment(count_r);
      end if;
    end if;
  end process p_counter;

  count_o <= std_logic_vector(count_r);
end architecture rtl;
