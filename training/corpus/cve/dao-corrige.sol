// CHEMIN: contracts/DAOSur.sol
// ATTENDU: rien
pragma solidity 0.8.24;
contract DAOSur is ReentrancyGuard {
  mapping(address => uint) public balances;
  function withdraw() public nonReentrant {
    uint montant = balances[msg.sender];
    balances[msg.sender] = 0;
    (bool ok, ) = msg.sender.call{value: montant}("");
    require(ok);
  }
}
