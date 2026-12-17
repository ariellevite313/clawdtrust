// CHEMIN: src/main/java/app/LdapEncode.java
// ATTENDU: rien
@WebServlet("/LdapEncode")
public class LdapEncode extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getHeader("X-Utilisateur");
    String filtre = "(&(objectclass=person)(uid=" + org.owasp.esapi.ESAPI.encoder().encodeForLDAP(param) + "))";
    ctx.search("ou=users,ou=system", filtre, new javax.naming.directory.SearchControls());
  }
}
