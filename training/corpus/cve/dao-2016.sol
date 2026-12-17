// CHEMIN: contracts/DAO.sol
// ATTENDU: Réentrance possible
pragma solidity 0.8.24;
contract DAO {
  mapping(address => uint) public balances;
  function withdraw() public {
    uint montant = balances[msg.sender];
    (bool ok, ) = msg.sender.call{value: montant}(""); // VULN:logique
    require(ok);
    balances[msg.sender] = 0;
  }
}
