// CHEMIN: src/main/java/app/LdapFiltre.java
// ATTENDU: requête LDAP
@WebServlet("/LdapFiltre")
public class LdapFiltre extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getHeader("X-Utilisateur");
    String filtre = "(&(objectclass=person)(uid=" + param + "))";
    javax.naming.directory.DirContext ctx = annuaire.getDirContext();
    ctx.search("ou=users,ou=system", filtre, new javax.naming.directory.SearchControls()); // VULN:auth
  }
}
